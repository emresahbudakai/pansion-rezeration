import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { useStructure } from '@/settings/useStructure';
import {
  anyNeedsGuestPresent,
  anyPastArrival,
  buildBookingRequest,
  firstArrival,
  liraToMinor,
  type BookingForm,
  type CreateBookingRequest,
  type RoomLine,
} from '@/stays/bookingForm';
import { conflictLines, optionHeldLines } from '@/stays/conflicts';
import {
  addDays,
  dayIn,
  defaultOptionExpiry,
  nightsBetween,
  optionEndsAfterArrival,
  timeIn,
  todayIn,
  zonedDateTimeToIso,
} from '@/stays/dates';
import { GUEST_NAME_MAX, GUEST_NOTE_MAX, STAY_NIGHTS_MAX, maxGuests } from '@/stays/limits';
import { formatPhoneInput, limitPhoneDigits } from '@/stays/phone';
import { usePhoneCheck } from '@/stays/usePhoneCheck';
import { useStayMutation } from '@/stays/useStayMutation';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { ConflictNotice } from '@/ui/ConflictNotice';
import { DateField } from '@/ui/DateField';
import { ErrorText } from '@/ui/ErrorText';
import { DismissKeyboard } from '@/ui/Screen';
import { FormCancel } from '@/ui/FormCancel';
import { NightsPicker } from '@/ui/NightsPicker';
import { SectionHeader } from '@/ui/SectionHeader';
import { Tag } from '@/ui/Tag';
import { TextField } from '@/ui/TextField';
import { TextLink } from '@/ui/TextLink';
import { TimeField } from '@/ui/TimeField';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { RoomCard } from '@/stays/RoomCard';

type Room = components['schemas']['RoomDto'];
type Pension = components['schemas']['PensionDto'];
type Guest = components['schemas']['GuestSummary'];
type Params = { roomId?: string; checkIn?: string; checkOut?: string; rooms?: string; guests?: string };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_GUESTS = 2;
const LOOKUP_DIGITS = 10;
const LOOKUP_DELAY_MS = 400;

const defaultGuests = (room: Room) => Math.min(DEFAULT_GUESTS, room.beds);

/** A real calendar day: '2026-13-45' has the shape but rolls over, so it does not survive the round trip. */
const isDay = (d: string | undefined): d is string => !!d && DAY_RE.test(d) && addDays(d, 0) === d;

function initialValues(params: Params, rooms: Room[], today: string) {
  const checkIn = isDay(params.checkIn) ? params.checkIn : today;
  const checkOut = isDay(params.checkOut) && params.checkOut > checkIn ? params.checkOut : addDays(checkIn, 1);
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const ids = (params.rooms ? params.rooms.split(',') : params.roomId ? [params.roomId] : []).filter(
    (id, i, all) => byId.has(id) && all.indexOf(id) === i,
  );
  const picked = ids.map((id) => byId.get(id) as Room);
  const guests = Number(params.guests);
  let lines: RoomLine[];
  if (params.rooms && Number.isInteger(guests) && guests > 0) {
    // The searched head count is spread over the picked rooms: one each, then beds filled in order.
    const counts = picked.map(() => 1);
    let left = guests - picked.length;
    picked.forEach((room, i) => {
      const add = Math.max(0, Math.min(room.beds - 1, left));
      counts[i] += add;
      left -= add;
    });
    // Overflow lands on the first room (over-beds warning), but never past the stepper's limit.
    if (left > 0 && counts.length > 0) counts[0] = Math.min(maxGuests(picked[0].beds), counts[0] + left);
    lines = picked.map((room, i) => ({ roomId: room.id, guestCount: counts[i], ownDates: null }));
  } else {
    lines = picked.map((room) => ({ roomId: room.id, guestCount: defaultGuests(room), ownDates: null }));
  }
  return { checkIn, checkOut, lines };
}

export default function NewStay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<Params>();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const structure = useStructure();

  if (!pension.data || !structure.data) {
    const error = pension.error ?? structure.error;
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
              }}
            />
          </>
        ) : (
          <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
        )}
      </SafeAreaView>
    );
  }
  const rooms = structure.data.groups.flatMap((g) => g.rooms);
  return <Form pensionId={pensionId} pension={pension.data} rooms={rooms} params={params} />;
}

function Form({ pensionId, pension, rooms, params }: { pensionId: string; pension: Pension; rooms: Room[]; params: Params }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const tz = pension.timezone;
  // Mount-time value: "today" is in the pension's zone.
  const [today] = useState(() => todayIn(tz));
  const [initial] = useState(() => initialValues(params, rooms, today));

  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [known, setKnown] = useState<{ phone: string; visitCount: number } | null>(null);
  const [checkIn, setCheckIn] = useState(initial.checkIn);
  const [checkOut, setCheckOut] = useState(initial.checkOut);
  const [lines, setLines] = useState<RoomLine[]>(initial.lines);
  const [adding, setAdding] = useState(false);
  const [openRoom, setOpenRoom] = useState<string | undefined>(initial.lines[0]?.roomId);
  const [guestPresent, setGuestPresent] = useState<boolean | null>(null);
  const [depositReceived, setDepositReceived] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [optionOpen, setOptionOpen] = useState(false);
  const [optionTouched, setOptionTouched] = useState(false);
  const [expiryArrival, setExpiryArrival] = useState(initial.checkIn);
  const [initialExpiry] = useState(() => defaultOptionExpiry(tz, initial.checkIn));
  const [optionDay, setOptionDay] = useState(() => dayIn(initialExpiry, tz));
  const [optionTime, setOptionTime] = useState(() => timeIn(initialExpiry, tz));
  const [pickingCheckOut, setPickingCheckOut] = useState(false);
  const phoneCheck = usePhoneCheck(phone, pension.countryCode);
  const [sent, setSent] = useState<CreateBookingRequest | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Set when "Opsiyonlu kaydet" opens the end day/time: the next layout scrolls them into view.
  const revealOption = useRef(false);

  // --- guest lookup by phone (decision 7) ---
  const typedPhone = useRef('');
  // The lookup of one phone, kept while in flight and after: saving awaits it (see send). A failed one is dropped.
  const lookup = useRef<{ phone: string; promise: Promise<Guest | null> } | null>(null);
  const lookUp = useCallback(
    (raw: string): Promise<Guest | null> => {
      const value = raw.trim();
      if (value === '') return Promise.resolve(null);
      if (lookup.current?.phone === value) return lookup.current.promise;
      const promise = (async () => {
        const res = unwrap(
          await api.POST('/api/pensions/{pid}/guests/lookup', { params: { path: { pid: pensionId } }, body: { phone: value } }),
        );
        const guest = res.guest ?? null;
        if (typedPhone.current.trim() !== value) return guest; // the number changed meanwhile
        if (!guest) {
          setKnown(null);
          return null;
        }
        setKnown({ phone: value, visitCount: guest.visitCount });
        // Only empty fields are filled: what the owner typed wins.
        setName((n) => (n.trim() === '' ? guest.name : n));
        setNote((n) => (n.trim() === '' ? (guest.note ?? '') : n));
        return guest;
      })();
      const entry = { phone: value, promise };
      lookup.current = entry;
      promise.catch(() => {
        if (lookup.current === entry) lookup.current = null;
      });
      return promise;
    },
    [pensionId],
  );
  // While typing the lookup is only a convenience; a failure there is retried when saving.
  const lookUpQuietly = useCallback((raw: string) => void lookUp(raw).catch(() => undefined), [lookUp]);
  useEffect(() => {
    typedPhone.current = phone;
    if (phone.replace(/\D/g, '').length < LOOKUP_DIGITS) return;
    const timer = setTimeout(() => lookUpQuietly(phone), LOOKUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [phone, lookUpQuietly]);

  // --- availability hint for the picked rooms (never blocks saving) ---
  const availability = useQuery({
    queryKey: ['availability', pensionId, checkIn, checkOut, 1],
    queryFn: async () =>
      unwrap(
        await api.GET('/api/pensions/{pid}/availability', {
          params: { path: { pid: pensionId }, query: { checkIn, checkOut, guests: 1 } },
        }),
      ),
    enabled: lines.length > 0,
  });

  const save = useStayMutation(
    async (body: CreateBookingRequest) =>
      unwrap(await api.POST('/api/pensions/{pid}/bookings', { params: { path: { pid: pensionId } }, body })),
    { pensionId },
  );
  const sending = useRef(false);
  // The screen can be left while the phone lookup is in flight: nothing is sent then.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The phone lookup is being awaited before the booking goes out.
  const [waiting, setWaiting] = useState(false);
  const [lookupError, setLookupError] = useState<unknown>(null);
  /**
   * `resolveGuest` (every send but the override resend, which repeats `sent`): the booking clears a known
   * guest's stored note when it carries none, so the phone lookup is awaited first and its note kept.
   */
  async function send(body: CreateBookingRequest, resolveGuest: boolean) {
    // Locked until the answer: the same booking is never sent twice.
    if (sending.current) return;
    sending.current = true;
    setLookupError(null);
    let final = body;
    if (resolveGuest) {
      let guest: Guest | null;
      setWaiting(true);
      try {
        guest = await lookUp(body.phone);
      } catch (e) {
        // Without the answer the guest's note could be wiped: nothing is sent.
        sending.current = false;
        if (mounted.current) {
          setWaiting(false);
          setLookupError(e);
        }
        return;
      }
      if (!mounted.current) {
        sending.current = false;
        return;
      }
      setWaiting(false);
      if (guest?.note && body.note === undefined) {
        final = { ...body, note: guest.note };
        setNote(guest.note);
      }
    }
    setSent(final);
    save.mutate(final, {
      onSuccess: (res) => {
        const first = res.stays.find((s) => s.roomId === body.rooms[0]?.roomId) ?? res.stays[0];
        if (!first) return;
        // Close the form first: the stay then opens inside the tab the form was opened from.
        router.dismiss();
        router.push(`/stays/${first.id}`);
      },
      onSettled: () => {
        sending.current = false;
      },
    });
  }

  const roomsById = new Map(rooms.map((r) => [r.id, r]));
  const roomName = (id: string) => roomLabel(roomsById.get(id)?.name ?? '');
  const nights = nightsBetween(checkIn, checkOut);
  const pastArrival = anyPastArrival({ today, checkIn, checkOut, rooms: lines });
  const askPresent = anyNeedsGuestPresent({ today, checkIn, checkOut, rooms: lines });
  // The option should end before the first guest arrives, whichever room that is.
  const arrival = firstArrival({ today, checkIn, checkOut, rooms: lines });
  // The default end follows that arrival until the owner picks a day or time (adjusted while rendering).
  if (arrival !== expiryArrival) {
    setExpiryArrival(arrival);
    if (!optionTouched) {
      const expiry = defaultOptionExpiry(tz, arrival);
      setOptionDay(dayIn(expiry, tz));
      setOptionTime(timeIn(expiry, tz));
    }
  }
  const depositOk = !pension.depositTracking || !depositReceived || depositAmount.trim() === '' || liraToMinor(depositAmount) !== null;

  const missing: string[] = [];
  if (phone.trim() === '' || phoneCheck.problem !== null) missing.push(t('stays.phone'));
  if (name.trim() === '') missing.push(t('stays.guestName'));
  if (lines.length === 0) missing.push(t('stays.missingRoom'));
  if (askPresent && guestPresent === null) missing.push(t('stays.missingGuestPresent'));
  const canSave = missing.length === 0 && depositOk;
  const dirty =
    phone !== '' ||
    name !== '' ||
    note !== '' ||
    checkIn !== initial.checkIn ||
    checkOut !== initial.checkOut ||
    JSON.stringify(lines) !== JSON.stringify(initial.lines) ||
    guestPresent !== null ||
    depositReceived ||
    depositAmount !== '' ||
    optionTouched;

  const form = (option: boolean): BookingForm => ({
    today,
    phone,
    name,
    note,
    checkIn,
    checkOut,
    rooms: lines,
    option,
    optionExpiresAt: option ? zonedDateTimeToIso(optionDay, optionTime, tz) : undefined,
    guestPresent,
    depositTracking: pension.depositTracking,
    depositReceived,
    depositAmount,
  });

  const changeCheckIn = (day: string) => {
    setCheckIn(day);
    if (nightsBetween(day, checkOut) < 1) setCheckOut(addDays(day, 1));
  };
  const changeCheckOut = (day: string) => setCheckOut(nightsBetween(checkIn, day) < 1 ? addDays(checkIn, 1) : day);
  const changeOptionDay = (day: string) => {
    setOptionTouched(true);
    setOptionDay(day);
  };
  const changeOptionTime = (time: string) => {
    setOptionTouched(true);
    setOptionTime(time);
  };
  const setGuests = (roomId: string, n: number) =>
    setLines((ls) => ls.map((l) => (l.roomId === roomId ? { ...l, guestCount: n } : l)));
  const setOwnDates = (roomId: string, ownDates: RoomLine['ownDates']) =>
    setLines((ls) => ls.map((l) => (l.roomId === roomId ? { ...l, ownDates } : l)));
  const removeLine = (roomId: string) => setLines((ls) => ls.filter((l) => l.roomId !== roomId));
  const addLine = (room: Room) => {
    setLines((ls) => (ls.some((l) => l.roomId === room.id) ? ls : [...ls, { roomId: room.id, guestCount: defaultGuests(room), ownDates: null }]));
    setOpenRoom(room.id);
    setAdding(false);
  };
  // One card is open at a time; when the open one is removed, the first card opens.
  const openId = lines.some((l) => l.roomId === openRoom) ? openRoom : lines[0]?.roomId;

  const freeIds = availability.data ? new Set(availability.data.rooms.map((r) => r.roomId)) : null;
  // Rooms with their own dates check them on their own card.
  const busy = freeIds
    ? lines.filter((l) => l.ownDates === null && !freeIds.has(l.roomId)).map((l) => roomName(l.roomId))
    : [];
  const addable = rooms.filter((r) => !lines.some((l) => l.roomId === r.id));

  // A refusal only explains the body that was sent. Once the owner edits the form, the old
  // notice (and its "Yine de kaydet", which would resend the old body) is no longer shown.
  const unchanged =
    sent !== null &&
    JSON.stringify(buildBookingRequest(form(sent.option))) === JSON.stringify({ ...sent, overrideOptions: false });
  const error = unchanged ? save.error : null;
  const apiError = error instanceof ApiError ? error : null;
  let notice: string[] = [];
  // STAY_CONFLICT is shown on the card of each blocked room; only a conflict naming none of them stays below.
  const cardNotice = new Map<string, string[]>();
  if (apiError?.problem && apiError.code === 'STAY_CONFLICT') {
    const problem = apiError.problem;
    for (const room of sent?.rooms ?? []) {
      const mine = (problem.conflicts ?? []).filter((c) => c.roomId === room.roomId);
      if (mine.length > 0) cardNotice.set(room.roomId, conflictLines({ ...problem, conflicts: mine }, t, room.checkIn ?? sent?.checkIn));
    }
    if (cardNotice.size === 0) notice = conflictLines(problem, t, sent?.checkIn ?? checkIn);
  } else if (apiError?.problem && apiError.code === 'OPTION_HELD') {
    notice = [...optionHeldLines(apiError.problem, t, tz), t('stays.overrideWarning')];
  }
  // The exact body that was refused, sent again with the option override.
  const overrideBody = apiError?.code === 'OPTION_HELD' && sent ? { ...sent, overrideOptions: true } : null;

  // The bar keeps one short line: the refusal or failed lookup, else what is still missing. Longer notices sit at the end of the form.
  const shownError = error && notice.length === 0 && cardNotice.size === 0 ? error : lookupError;
  const barMessage = shownError
    ? errorMessage(shownError, t)
    : missing.length > 0
      ? t('stays.missing', { fields: missing.join(', ') })
      : null;
  // A new notice at the end of the form is scrolled into view.
  const noticeText = notice.join('\n');
  useEffect(() => {
    if (noticeText !== '') scroll.current?.scrollToEnd({ animated: true });
  }, [noticeText]);

  const visits = known && known.phone === phone.trim() && known.visitCount > 0 ? t('stays.visits', { count: known.visitCount }) : null;

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <FormCancel dirty={dirty} />
      {/* iOS: the ScrollView insets itself for the keyboard; Android: the view shrinks above it. */}
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'android' ? 'height' : undefined}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.grow}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          onContentSizeChange={() => {
            // The option's end day/time open at the bottom of the form: bring them into view.
            if (!revealOption.current) return;
            revealOption.current = false;
            scroll.current?.scrollToEnd({ animated: true });
          }}>
          <DismissKeyboard style={styles.content}>
            <SectionHeader title={t('stays.guestSection')} />
            <TextField
              label={t('stays.phone')}
              value={phone}
              onChangeText={(text) => setPhone(formatPhoneInput(limitPhoneDigits(text), pension.countryCode))}
              onBlur={() => {
                phoneCheck.onBlur();
                lookUpQuietly(phone);
              }}
              error={phoneCheck.error}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              maxLength={30}
            />
            <TextField
              label={t('stays.guestName')}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              maxLength={GUEST_NAME_MAX}
              trailing={visits ? <Tag label={visits} /> : null}
            />
            <TextField label={t('stays.note')} value={note} onChangeText={setNote} placeholder={t('stays.noteHint')} maxLength={GUEST_NOTE_MAX} />

            <SectionHeader title={t('stays.dates')} />
            <DateField label={t('stays.checkIn')} value={checkIn} onChange={changeCheckIn} />
            <NightsPicker checkIn={checkIn} nights={nights} onChange={(n) => setCheckOut(addDays(checkIn, n))} max={STAY_NIGHTS_MAX} />
            <TextLink title={t('stays.pickCheckOut')} onPress={() => setPickingCheckOut((p) => !p)} />
            {pickingCheckOut ? (
              <DateField label={t('stays.checkOut')} value={checkOut} minimumDay={addDays(checkIn, 1)} onChange={changeCheckOut} />
            ) : null}
            {busy.length > 0 ? (
              <Text style={[type.body, { color: colors.status.attention.color }]}>{t('stays.roomBusy', { rooms: busy.join(', ') })}</Text>
            ) : null}

            <SectionHeader title={t('stays.rooms')} />
            {lines.map((line, index) => {
              const room = roomsById.get(line.roomId);
              if (!room) return null;
              return (
                <RoomCard
                  key={line.roomId}
                  pensionId={pensionId}
                  room={room}
                  line={line}
                  open={line.roomId === openId}
                  onOpen={() => setOpenRoom(line.roomId)}
                  checkIn={checkIn}
                  checkOut={checkOut}
                  onGuests={(n) => setGuests(line.roomId, n)}
                  onRemove={() => removeLine(line.roomId)}
                  onOwnDates={(own) => setOwnDates(line.roomId, own)}
                  // A room that already has its own dates keeps the choice (e.g. it became first when the first was removed).
                  canOwnDates={index > 0 || line.ownDates !== null}
                  notice={cardNotice.get(line.roomId) ?? []}
                />
              );
            })}
            <Button title={t('stays.addRoom')} variant="secondary" icon="add" fullWidth onPress={() => setAdding((a) => !a)} />
            {adding ? (
              addable.length > 0 ? (
                <View style={styles.addList}>
                  {addable.map((room) => (
                    <Button
                      key={room.id}
                      title={t('stays.addRoomOption', { room: roomLabel(room.name), beds: bedsLabel(room.beds) })}
                      variant="secondary"
                      fullWidth
                      onPress={() => addLine(room)}
                    />
                  ))}
                </View>
              ) : (
                <Text style={[type.body, { color: colors.textMuted }]}>{t('stays.noRoomsLeft')}</Text>
              )
            ) : null}

            {askPresent ? (
              <View style={styles.question}>
                <Text style={[type.body, { color: colors.text }]}>{t('stays.guestPresentQuestion')}</Text>
                <View style={styles.row}>
                  <Button
                    title={t('stays.yes')}
                    variant={guestPresent === true ? 'primary' : 'secondary'}
                    onPress={() => setGuestPresent(true)}
                  />
                  <Button
                    title={t('stays.no')}
                    variant={guestPresent === false ? 'primary' : 'secondary'}
                    onPress={() => setGuestPresent(false)}
                  />
                </View>
              </View>
            ) : null}

            {pension.depositTracking ? (
              <>
                <Checkbox label={t('stays.depositReceived')} checked={depositReceived} onPress={() => setDepositReceived((d) => !d)} />
                {depositReceived ? (
                  <TextField
                    label={t('stays.depositAmount')}
                    value={depositAmount}
                    onChangeText={setDepositAmount}
                    keyboardType="decimal-pad"
                    maxLength={12}
                    error={depositOk ? undefined : t('stays.depositInvalid')}
                  />
                ) : null}
              </>
            ) : null}

            {!pastArrival && optionOpen ? (
              <>
                <DateField label={t('stays.optionUntilDay')} value={optionDay} minimumDay={today} onChange={changeOptionDay} />
                <TimeField label={t('stays.optionUntilTime')} value={optionTime} onChange={changeOptionTime} />
                {optionEndsAfterArrival(zonedDateTimeToIso(optionDay, optionTime, tz), arrival, tz) ? (
                  <Text style={[type.body, { color: colors.status.attention.color }]}>{t('stays.optionAfterArrival')}</Text>
                ) : null}
              </>
            ) : null}
            {notice.length > 0 ? <ConflictNotice lines={notice} /> : null}
          </DismissKeyboard>
        </ScrollView>
        <ActionBar message={barMessage}>
          {overrideBody ? (
            <Button
              title={t('stays.saveAnyway')}
              variant="danger"
              disabled={save.isPending}
              onPress={() => void send(overrideBody, false)}
            />
          ) : null}
          <Button
            title={t('common.save')}
            fullWidth
            disabled={!canSave || save.isPending || waiting}
            loading={waiting || (save.isPending && sent?.option === false)}
            onPress={() => void send(buildBookingRequest(form(false)), true)}
          />
          {!pastArrival ? (
            <Button
              title={t('stays.saveOption')}
              variant="secondary"
              fullWidth
              disabled={!canSave || save.isPending || waiting}
              loading={waiting || (save.isPending && sent?.option === true)}
              onPress={() => {
                if (optionOpen) {
                  void send(buildBookingRequest(form(true)), true);
                  return;
                }
                revealOption.current = true;
                setOptionOpen(true);
              }}
            />
          ) : null}
        </ActionBar>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: space.lg, gap: space.md },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  grow: { flexGrow: 1 },
  addList: { gap: space.sm },
  question: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
});
