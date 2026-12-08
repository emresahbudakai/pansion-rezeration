import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { DismissKeyboard } from '@/ui/Screen';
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
          <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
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
  const askPhone = () =>
    Alert.alert(phone, undefined, [
      { text: t('stays.call'), onPress: () => openUrl(callUrl(phone)) },
      { text: t('stays.whatsApp'), onPress: () => openUrl(whatsAppUrl(phone)) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  const groups = groupStays(stays, today);
  const now = new Date();
  const sections: Section[] = ['upcoming', 'past', 'cancelled'];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'android' ? 'height' : undefined}>
        <ScrollView contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
          <DismissKeyboard style={styles.content}>
            {editing ? (
              <EditForm pensionId={pensionId} countryCode={countryCode} guest={guest} onDone={() => setEditing(false)} />
            ) : (
              <>
                <Text style={[styles.name, { color: colors.text }]}>{guest.name}</Text>
                {phone ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={phone}
                    accessibilityHint={t('stays.phoneHint')}
                    onPress={askPhone}
                    style={styles.phone}>
                    <Text style={[styles.phoneText, { color: colors.primary }]}>{phone}</Text>
                  </Pressable>
                ) : null}
                {guest.note ? <Text style={{ color: colors.textMuted }}>{guest.note}</Text> : null}
                <Text style={{ color: colors.textMuted }}>{t('stays.visits', { count: guest.visitCount })}</Text>
                {canEdit ? <Button title={t('guests.edit')} variant="secondary" onPress={() => setEditing(true)} /> : null}
              </>
            )}

            {stays.length === 0 ? <Text style={{ color: colors.textMuted }}>{t('guests.noStays')}</Text> : null}
            {sections.map((section) =>
              groups[section].length > 0 ? (
                <View key={section} testID={`section-${section}`} style={styles.section}>
                  <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textMuted }]}>
                    {t(`guests.${section}`)}
                  </Text>
                  {groups[section].map((s) => {
                    const title = t('stays.roomTitle', { room: roomLabel(s.roomName) });
                    const line = t('guests.stayLine', {
                      range: formatRange(s.checkIn, s.checkOut),
                      people: t('stays.guestsValue', { count: s.guestCount }),
                    });
                    const state =
                      s.status === 'CANCELLED'
                        ? t(`guests.reason.${s.cancelReason ?? 'CANCELLED'}`, { defaultValue: t('stays.kind.cancelled') })
                        : null;
                    return (
                      <Pressable
                        key={s.stayId}
                        accessibilityRole="button"
                        onPress={() => router.push(`/stays/${s.stayId}`)}
                        style={[styles.stay, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                        <Text style={[styles.stayTitle, { color: colors.text }]}>{title}</Text>
                        <Text style={{ color: colors.textMuted }}>{line}</Text>
                        {state ? (
                          <Text style={{ color: colors.textMuted }}>{state}</Text>
                        ) : (
                          <StatusBadge kind={stayKind({ status: s.status as Status, checkIn: s.checkIn }, today, now)} />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null,
            )}
          </DismissKeyboard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function EditForm({ pensionId, countryCode, guest, onDone }: { pensionId: string; countryCode: string; guest: Guest; onDone: () => void }) {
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
      {missing.length > 0 ? <Text style={{ color: colors.textMuted }}>{t('stays.missing', { fields: missing.join(', ') })}</Text> : null}
      <Button title={t('common.save')} disabled={missing.length > 0 || busy} loading={busy} onPress={submit} />
      <Button title={t('guests.cancelEdit')} variant="secondary" disabled={busy} onPress={onDone} />
    </View>
  );
}

function phoneOwner(error: unknown): { id: string; name: string } | null {
  if (!(error instanceof ApiError) || error.code !== 'PHONE_TAKEN') return null;
  const id = error.problem?.otherGuestId;
  return id ? { id, name: error.problem?.otherGuestName ?? '' } : null;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: 16, gap: 12 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  grow: { flexGrow: 1 },
  name: { fontSize: 22, fontWeight: '700' },
  phone: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  phoneText: { fontSize: 18, textDecorationLine: 'underline' },
  form: { gap: 12 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '600' },
  stay: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 4, minHeight: 48 },
  stayTitle: { fontSize: 16, fontWeight: '600' },
});
