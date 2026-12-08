import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { useStructure } from '@/settings/useStructure';
import { liraToMinor } from '@/stays/bookingForm';
import { conflictLines, optionHeldLines } from '@/stays/conflicts';
import { addDays, nightsBetween } from '@/stays/dates';
import {
  buildGuestPatch,
  buildStayPatch,
  editValuesOf,
  rebaseEdit,
  type EditValues,
  type StayDetail,
  type UpdateGuestRequest,
  type UpdateStayRequest,
} from '@/stays/editStay';
import { stayKey } from '@/stays/keys';
import { GUEST_NAME_MAX, GUEST_NOTE_MAX, STAY_NIGHTS_MAX, maxGuests } from '@/stays/limits';
import { formatPhoneInput, limitPhoneDigits } from '@/stays/phone';
import { usePhoneCheck } from '@/stays/usePhoneCheck';
import { useStayMutation } from '@/stays/useStayMutation';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ConflictNotice } from '@/ui/ConflictNotice';
import { DateField } from '@/ui/DateField';
import { ErrorText } from '@/ui/ErrorText';
import { DismissKeyboard } from '@/ui/Screen';
import { FormCancel } from '@/ui/FormCancel';
import { NightsPicker } from '@/ui/NightsPicker';
import { Stepper } from '@/ui/Stepper';
import { TextField } from '@/ui/TextField';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';

type Room = components['schemas']['RoomDto'];
type Pension = components['schemas']['PensionDto'];

const MIN_GUESTS = 1;
/** Head count limit when the stay's room is not among the active ones (archived). */
const MAX_GUESTS = 30;

export default function EditStay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { sid } = useLocalSearchParams<{ sid: string }>();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const stayId = sid ?? '';
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const structure = useStructure();
  const stay = useQuery({
    queryKey: stayKey(pensionId, stayId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/stays/{sid}', { params: { path: { pid: pensionId, sid: stayId } } })),
    enabled: pensionId !== '' && stayId !== '',
  });

  if (!pension.data || !structure.data || !stay.data) {
    const error = pension.error ?? structure.error ?? stay.error;
    return (
      <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.root, styles.padded, { backgroundColor: colors.background }]}>
        <FormCancel dirty={false} />
        {error ? (
          <>
            <ErrorText message={errorMessage(error, t)} />
            <Button
              title={t('common.retry')}
              variant="secondary"
              onPress={() => {
                void pension.refetch();
                void structure.refetch();
                void stay.refetch();
              }}
            />
          </>
        ) : (
          <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
        )}
      </SafeAreaView>
    );
  }
  // Active rooms only: the structure does not list archived ones.
  const rooms = structure.data.groups.flatMap((g) => g.rooms);
  return <Form pensionId={pensionId} pension={pension.data} rooms={rooms} stay={stay.data} />;
}

function Form({ pensionId, pension, rooms, stay }: { pensionId: string; pension: Pension; rooms: Room[]; stay: StayDetail }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const [seen, setSeen] = useState(stay);
  const [base, setBase] = useState(() => editValuesOf(stay));
  const [values, setValues] = useState<EditValues>(base);
  if (seen !== stay) {
    // The stay was re-read (e.g. after STAY_CHANGED): untouched fields follow it, typed ones stay.
    const fresh = editValuesOf(stay);
    setSeen(stay);
    setBase(fresh);
    setValues(rebaseEdit(values, base, fresh));
  }
  const set = <K extends keyof EditValues>(key: K, value: EditValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  const [sent, setSent] = useState<UpdateStayRequest | null>(null);
  const [stayDone, setStayDone] = useState(false);
  const saveStay = useStayMutation(
    async (body: UpdateStayRequest) =>
      unwrap(await api.PATCH('/api/pensions/{pid}/stays/{sid}', { params: { path: { pid: pensionId, sid: stay.id } }, body })),
    { pensionId, stayId: stay.id },
  );
  const saveGuest = useStayMutation(
    async (body: UpdateGuestRequest) =>
      unwrap(await api.PATCH('/api/pensions/{pid}/guests/{gid}', { params: { path: { pid: pensionId, gid: stay.guest.id } }, body })),
    { pensionId },
  );
  const sending = useRef(false);
  const [pickingCheckOut, setPickingCheckOut] = useState(false);
  const phoneCheck = usePhoneCheck(values.phone, pension.countryCode);

  /** Stay first, then guest. A refused stay stops there; a refused guest after a saved stay says so. */
  function send(stayBody: UpdateStayRequest | null) {
    if (sending.current) return;
    const guestBody = buildGuestPatch(stay.guest, values);
    if (!stayBody && !guestBody) {
      router.back();
      return;
    }
    sending.current = true;
    saveGuest.reset();
    setStayDone(false);
    const writeGuest = () => {
      if (!guestBody) {
        sending.current = false;
        router.back();
        return;
      }
      saveGuest.mutate(guestBody, {
        onSuccess: () => router.back(),
        onSettled: () => {
          sending.current = false;
        },
      });
    };
    if (!stayBody) {
      saveStay.reset();
      setSent(null);
      writeGuest();
      return;
    }
    setSent(stayBody);
    saveStay.mutate(stayBody, {
      onSuccess: () => {
        setStayDone(true);
        writeGuest();
      },
      onError: () => {
        sending.current = false;
      },
    });
  }

  const roomsById = new Map(rooms.map((r) => [r.id, r]));
  const room = roomsById.get(values.roomId);
  const depositOk =
    !pension.depositTracking || !values.depositReceived || values.depositAmount.trim() === '' || liraToMinor(values.depositAmount) !== null;
  const missing: string[] = [];
  if (values.name.trim() === '') missing.push(t('stays.guestName'));
  if ((values.phone.trim() === '' && stay.guest.phone) || phoneCheck.problem !== null) missing.push(t('stays.phone'));
  const canSave = missing.length === 0 && depositOk;
  const dirty = JSON.stringify(values) !== JSON.stringify(base);
  const busy = saveStay.isPending || saveGuest.isPending;

  const changeCheckIn = (day: string) =>
    setValues((v) => ({ ...v, checkIn: day, checkOut: nightsBetween(day, v.checkOut) < 1 ? addDays(day, 1) : v.checkOut }));
  const changeCheckOut = (day: string) =>
    setValues((v) => ({ ...v, checkOut: nightsBetween(v.checkIn, day) < 1 ? addDays(v.checkIn, 1) : day }));

  const stayBody = buildStayPatch(stay, { ...values, depositTracking: pension.depositTracking });
  // A refusal only explains the body that was sent. Once the stay fields are edited, the old notice (and its
  // "Yine de kaydet", which would resend the old body) is hidden. STAY_CHANGED stays: it explains the re-read.
  const unchanged = sent !== null && JSON.stringify(stayBody) === JSON.stringify({ ...sent, overrideOptions: false });
  const stayError = saveStay.error;
  const apiError = stayError instanceof ApiError ? stayError : null;
  const shownStayError = apiError?.code === 'STAY_CHANGED' || unchanged ? stayError : null;
  let notice: string[] = [];
  if (shownStayError && apiError?.problem && apiError.code === 'STAY_CONFLICT') {
    notice = conflictLines(apiError.problem, t, values.checkIn);
  } else if (shownStayError && apiError?.problem && apiError.code === 'OPTION_HELD') {
    notice = [...optionHeldLines(apiError.problem, t, pension.timezone), t('stays.overrideWarning')];
  }
  const overrideBody = shownStayError && apiError?.code === 'OPTION_HELD' && sent ? { ...sent, overrideOptions: true } : null;

  const guestError = saveGuest.error;
  let guestMessage: string | null = null;
  if (guestError) {
    const other = guestError instanceof ApiError && guestError.code === 'PHONE_TAKEN' ? guestError.problem?.otherGuestName : undefined;
    // Ruling L: only the message here; merging is done from the Guests screen (Task 10).
    const message = other ? t('errors.PHONE_TAKEN_NAMED', { name: other }) : errorMessage(guestError, t);
    guestMessage = stayDone ? t('stays.staySavedGuestFailed', { error: message }) : message;
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <FormCancel dirty={dirty} />
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'android' ? 'height' : undefined}>
        <ScrollView contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
          <DismissKeyboard style={styles.content}>
            <Text style={[styles.section, { color: colors.textMuted }]}>{t('stays.room')}</Text>
            <View style={styles.rooms}>
              {rooms.map((r) => {
                const picked = r.id === values.roomId;
                const label = t('stays.addRoomOption', { room: roomLabel(r.name), beds: bedsLabel(r.beds) });
                return (
                  <Pressable
                    key={r.id}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: picked }}
                    onPress={() => set('roomId', r.id)}
                    style={[
                      styles.roomChip,
                      { borderColor: colors.primary, backgroundColor: picked ? colors.primary : colors.surface },
                    ]}>
                    <Text style={{ color: picked ? colors.onPrimary : colors.text }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {values.roomId !== stay.roomId ? <Text style={{ color: colors.textMuted }}>{t('stays.roomMoveHint')}</Text> : null}

            <DateField label={t('stays.checkIn')} value={values.checkIn} onChange={changeCheckIn} />
            <NightsPicker
              checkIn={values.checkIn}
              nights={nightsBetween(values.checkIn, values.checkOut)}
              onChange={(n) => set('checkOut', addDays(values.checkIn, n))}
              max={STAY_NIGHTS_MAX}
            />
            <Pressable accessibilityRole="button" onPress={() => setPickingCheckOut((p) => !p)} style={styles.link}>
              <Text style={[styles.linkText, { color: colors.primary }]}>{t('stays.pickCheckOut')}</Text>
            </Pressable>
            {pickingCheckOut ? (
              <DateField label={t('stays.checkOut')} value={values.checkOut} minimumDay={addDays(values.checkIn, 1)} onChange={changeCheckOut} />
            ) : null}

            <Text style={[styles.section, { color: colors.textMuted }]}>{t('stays.guests')}</Text>
            <Stepper
              value={values.guestCount}
              min={MIN_GUESTS}
              max={room ? maxGuests(room.beds) : MAX_GUESTS}
              onChange={(n) => set('guestCount', n)}
              label={t('stays.guests')}
              format={(n) => t('stays.guestsValue', { count: n })}
            />
            {room && values.guestCount > room.beds ? (
              <Text style={{ color: colors.status.attention.color }}>
                {t('stays.overBeds', { room: roomLabel(room.name), beds: bedsLabel(room.beds), count: values.guestCount })}
              </Text>
            ) : null}

            {pension.depositTracking ? (
              <>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={t('stays.depositReceived')}
                  accessibilityState={{ checked: values.depositReceived }}
                  onPress={() => set('depositReceived', !values.depositReceived)}
                  style={styles.checkRow}>
                  <View
                    style={[
                      styles.box,
                      { borderColor: colors.primary, backgroundColor: values.depositReceived ? colors.primary : colors.surface },
                    ]}
                  />
                  <Text style={{ color: colors.text }}>{t('stays.depositReceived')}</Text>
                </Pressable>
                {values.depositReceived ? (
                  <TextField
                    label={t('stays.depositAmount')}
                    value={values.depositAmount}
                    onChangeText={(v) => set('depositAmount', v)}
                    keyboardType="decimal-pad"
                    maxLength={12}
                    error={depositOk ? undefined : t('stays.depositInvalid')}
                  />
                ) : null}
              </>
            ) : null}

            <Text style={[styles.section, { color: colors.textMuted }]}>{t('stays.guestSection')}</Text>
            <TextField
              label={t('stays.guestName')}
              value={values.name}
              onChangeText={(v) => set('name', v)}
              autoCapitalize="words"
              maxLength={GUEST_NAME_MAX}
            />
            <TextField
              label={t('stays.phone')}
              value={values.phone}
              onChangeText={(v) => set('phone', formatPhoneInput(limitPhoneDigits(v), pension.countryCode))}
              onBlur={phoneCheck.onBlur}
              error={phoneCheck.error}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              maxLength={30}
            />
            <TextField label={t('stays.note')} value={values.note} onChangeText={(v) => set('note', v)} placeholder={t('stays.noteHint')} maxLength={GUEST_NOTE_MAX} />

            {notice.length > 0 ? <ConflictNotice lines={notice} /> : null}
            {shownStayError && notice.length === 0 ? <ErrorText message={errorMessage(shownStayError, t)} /> : null}
            {guestMessage ? <ErrorText message={guestMessage} /> : null}
            {overrideBody ? (
              <Button title={t('stays.saveAnyway')} variant="danger" disabled={busy} onPress={() => send(overrideBody)} />
            ) : null}

            {missing.length > 0 ? (
              <Text style={{ color: colors.textMuted }}>{t('stays.missing', { fields: missing.join(', ') })}</Text>
            ) : null}
            <Button title={t('common.save')} disabled={!canSave || busy} loading={busy} onPress={() => send(stayBody)} />
          </DismissKeyboard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: 16, gap: 12 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  grow: { flexGrow: 1 },
  section: { fontSize: 14 },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roomChip: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 16, textDecorationLine: 'underline' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  box: { width: 24, height: 24, borderWidth: 2, borderRadius: 4 },
});
