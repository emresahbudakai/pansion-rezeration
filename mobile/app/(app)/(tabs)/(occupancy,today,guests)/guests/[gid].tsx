import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { formatRange, todayIn } from '@/stays/dates';
import { buildGuestPatch, type UpdateGuestRequest } from '@/stays/editStay';
import { guestKey, invalidateStays } from '@/stays/keys';
import { GUEST_NAME_MAX, GUEST_NOTE_MAX } from '@/stays/limits';
import { callUrl, formatPhoneInput, limitPhoneDigits, whatsAppUrl } from '@/stays/phone';
import { usePhoneCheck } from '@/stays/usePhoneCheck';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { stayKind } from '@/stays/visual';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { ActionTile, ActionTileRow } from '@/ui/ActionTile';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ErrorText } from '@/ui/ErrorText';
import { InfoRow } from '@/ui/InfoRow';
import { ListRow } from '@/ui/ListRow';
import { DismissKeyboard } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { StatusBadge } from '@/ui/StatusBadge';
import { TextField } from '@/ui/TextField';
import { roomLabel } from '@/stays/roomLabel';

type Guest = components['schemas']['GuestSummary'];
type GuestStay = components['schemas']['GuestStay'];
type Status = components['schemas']['StayDto']['status'];
type Section = 'upcoming' | 'past' | 'cancelled';

/** Spec 5.10: upcoming = leaves after today and not cancelled (earliest first); past and cancelled newest first. */
function groupStays(stays: GuestStay[], today: string): Record<Section, GuestStay[]> {
  const byCheckIn = (a: GuestStay, b: GuestStay) => a.checkIn.localeCompare(b.checkIn);
  const live = stays.filter((s) => s.status !== 'CANCELLED');
  return {
    upcoming: live.filter((s) => s.checkOut > today).sort(byCheckIn),
    past: live.filter((s) => s.checkOut <= today).sort((a, b) => byCheckIn(b, a)),
    cancelled: stays.filter((s) => s.status === 'CANCELLED').sort((a, b) => byCheckIn(b, a)),
  };
}

export default function GuestScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { gid } = useLocalSearchParams<{ gid: string }>();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const guestId = gid ?? '';
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const detail = useQuery({
    queryKey: guestKey(pensionId, guestId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/guests/{gid}', { params: { path: { pid: pensionId, gid: guestId } } })),
    enabled: pensionId !== '' && guestId !== '',
  });
  // Several people share the pension (decision 9): coming back to the screen shows fresh data.
  useRefreshOnFocus(detail.refetch);

  if (!pension.data || !detail.data) {
    const error = pension.error ?? detail.error;
    return (
      <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.root, styles.padded, { backgroundColor: colors.background }]}>
        {error ? (
          <>
            <ErrorText message={errorMessage(error, t)} />
            <Button
              title={t('common.retry')}
              variant="secondary"
              onPress={() => {
                void pension.refetch();
                void detail.refetch();
              }}
            />
          </>
        ) : (
          <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
        )}
      </SafeAreaView>
    );
  }
  return (
    <Detail
      pensionId={pensionId}
      countryCode={pension.data.countryCode}
      guest={detail.data.guest}
      stays={detail.data.stays}
      today={todayIn(pension.data.timezone)}
    />
  );
}

type DetailProps = { pensionId: string; countryCode: string; guest: Guest; stays: GuestStay[]; today: string };

function Detail({ pensionId, countryCode, guest, stays, today }: DetailProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { edit: canEdit } = useCan();
  const [editing, setEditing] = useState(false);

  const openUrl = (url: string) => {
    // No dialer (e.g. a tablet) or no browser: nothing useful to add for the owner.
    Linking.openURL(url).catch(() => undefined);
  };
  const phone = guest.phone ?? '';

  const groups = groupStays(stays, today);
  const now = new Date();
  const sections: Section[] = ['upcoming', 'past', 'cancelled'];

  const staySections = (
    <>
      {stays.length === 0 ? <Text style={[type.body, { color: colors.textMuted }]}>{t('guests.noStays')}</Text> : null}
      {sections.map((section) =>
        groups[section].length > 0 ? (
          <View key={section} testID={`section-${section}`} style={styles.section}>
            <SectionHeader title={t(`guests.${section}`)} />
            <View>
              {groups[section].map((s) => {
                const state =
                  s.status === 'CANCELLED'
                    ? t(`guests.reason.${s.cancelReason ?? 'CANCELLED'}`, { defaultValue: t('stays.kind.cancelled') })
                    : null;
                return (
                  <ListRow
                    key={s.stayId}
                    title={t('stays.roomTitle', { room: roomLabel(s.roomName) })}
                    subtitle={t('guests.stayLine', {
                      range: formatRange(s.checkIn, s.checkOut),
                      people: t('stays.guestsValue', { count: s.guestCount }),
                    })}
                    right={
                      state ? (
                        <Text style={[type.caption, { color: colors.textMuted }]}>{state}</Text>
                      ) : (
                        <StatusBadge kind={stayKind({ status: s.status as Status, checkIn: s.checkIn }, today, now)} />
                      )
                    }
                    onPress={() => router.push(`/stays/${s.stayId}`)}
                  />
                );
              })}
            </View>
          </View>
        ) : null,
      )}
    </>
  );

  if (editing) {
    return (
      <EditForm pensionId={pensionId} countryCode={countryCode} guest={guest} onDone={() => setEditing(false)}>
        {staySections}
      </EditForm>
    );
  }
  return (
    <Shell
      bar={
        canEdit ? (
          <ActionBar>
            <Button title={t('guests.edit')} fullWidth onPress={() => setEditing(true)} />
          </ActionBar>
        ) : null
      }>
      <View style={styles.header}>
        <Avatar name={guest.name} size={52} />
        <View style={styles.headerText}>
          <Text style={[type.heading, { color: colors.text }]}>{guest.name}</Text>
          {phone ? <Text style={[type.body, { color: colors.textMuted }]}>{phone}</Text> : null}
        </View>
      </View>
      {phone ? (
        <ActionTileRow>
          <ActionTile icon="call" label={t('stays.call')} onPress={() => openUrl(callUrl(phone))} />
          <ActionTile icon="whatsapp" label={t('stays.whatsApp')} onPress={() => openUrl(whatsAppUrl(phone))} />
        </ActionTileRow>
      ) : null}
      <Card>
        <Text style={[type.subheading, { color: colors.text }]}>{t('stays.visits', { count: guest.visitCount })}</Text>
        {guest.note ? <InfoRow label={t('stays.note')}>{guest.note}</InfoRow> : null}
      </Card>
      {staySections}
    </Shell>
  );
}

/** Scrolling body with an optional bottom bar; shared by the view and the edit form. */
function Shell({ children, bar }: { children: ReactNode; bar: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={bar ? ['left', 'right'] : ['bottom', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'android' ? 'height' : undefined}>
        <ScrollView contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
          <DismissKeyboard style={styles.content}>{children}</DismissKeyboard>
        </ScrollView>
        {bar}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type EditFormProps = { pensionId: string; countryCode: string; guest: Guest; onDone: () => void; children: ReactNode };

function EditForm({ pensionId, countryCode, guest, onDone, children }: EditFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [name, setName] = useState(guest.name);
  const [phone, setPhone] = useState(guest.phone ?? '');
  const [note, setNote] = useState(guest.note ?? '');
  const phoneCheck = usePhoneCheck(phone, countryCode);

  // Ruling S: the other guest is merged INTO this one. The backend keeps the source's phone (the number typed
  // here) and the name/note sent, so the result is exactly what the form says. A blank note clears it, so it is
  // sent only when this guest had a note to clear; otherwise it is left out and the other guest's note survives.
  const merge = useMutation({
    mutationFn: async (sourceId: string) =>
      unwrap(
        await api.POST('/api/pensions/{pid}/guests/{gid}/merge', {
          params: { path: { pid: pensionId, gid: guest.id } },
          body: {
            sourceGuestId: sourceId,
            name: name.trim(),
            ...(note.trim() !== '' || guest.note ? { note: note.trim() } : {}),
          },
        }),
      ),
    retry: false,
    onSuccess: () => {
      // The other guest's stays moved here: every stay and guest query is stale (invalidateStays covers both).
      // Not awaited: on a weak link the refetch must not hold the form open.
      void invalidateStays(qc, pensionId);
      onDone();
    },
  });

  const save = useMutation({
    mutationFn: async (body: UpdateGuestRequest) =>
      unwrap(await api.PATCH('/api/pensions/{pid}/guests/{gid}', { params: { path: { pid: pensionId, gid: guest.id } }, body })),
    retry: false,
    onSuccess: async () => {
      await invalidateStays(qc, pensionId);
      onDone();
    },
    onError: (error) => {
      const other = phoneOwner(error);
      if (!other) return;
      Alert.alert(t('guests.mergeTitle'), t('guests.mergeQuestion', { otherGuestName: other.name }), [
        // "No" keeps the form as typed.
        { text: t('stays.no'), style: 'cancel' },
        { text: t('stays.yes'), onPress: () => merge.mutate(other.id) },
      ]);
    },
  });

  const missing: string[] = [];
  if (name.trim() === '') missing.push(t('stays.guestName'));
  // Same rule as the stay edit form: a phone can be changed but not removed.
  if ((phone.trim() === '' && guest.phone) || phoneCheck.problem !== null) missing.push(t('stays.phone'));
  const busy = save.isPending || merge.isPending;
  const submit = () => {
    const body = buildGuestPatch(guest, { name, phone, note });
    if (!body) {
      onDone();
      return;
    }
    save.mutate(body);
  };

  // A phone owned by another guest is answered by the merge question, not an error line.
  const saveError = save.error && !phoneOwner(save.error) ? save.error : null;
  const error = saveError ?? merge.error;

  return (
    <Shell
      bar={
        <ActionBar>
          <Button title={t('common.save')} fullWidth disabled={missing.length > 0 || busy} loading={busy} onPress={submit} />
          <Button title={t('guests.cancelEdit')} variant="secondary" fullWidth disabled={busy} onPress={onDone} />
        </ActionBar>
      }>
      <View style={styles.form}>
      <TextField label={t('stays.guestName')} value={name} onChangeText={setName} autoCapitalize="words" maxLength={GUEST_NAME_MAX} />
      <TextField
        label={t('stays.phone')}
        value={phone}
        onChangeText={(text) => setPhone(formatPhoneInput(limitPhoneDigits(text), countryCode))}
        onBlur={phoneCheck.onBlur}
        error={phoneCheck.error}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={30}
      />
      <TextField label={t('stays.note')} value={note} onChangeText={setNote} placeholder={t('stays.noteHint')} maxLength={GUEST_NOTE_MAX} />
      {error ? <ErrorText message={errorMessage(error, t)} /> : null}
      {missing.length > 0 ? <Text style={[type.body, { color: colors.textMuted }]}>{t('stays.missing', { fields: missing.join(', ') })}</Text> : null}
    </View>
      {children}
    </Shell>
  );
}

function phoneOwner(error: unknown): { id: string; name: string } | null {
  if (!(error instanceof ApiError) || error.code !== 'PHONE_TAKEN') return null;
  const id = error.problem?.otherGuestId;
  return id ? { id, name: error.problem?.otherGuestName ?? '' } : null;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: space.lg, gap: space.md },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  grow: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1, gap: space.xs },
  form: { gap: space.md },
  section: { gap: space.sm },
});
