import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { ApiError, errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { liraToMinor } from '@/stays/bookingForm';
import { CheckInSheet } from '@/stays/CheckInSheet';
import { checkInTargets } from '@/stays/checkInTargets';
import { conflictLines, optionHeldLines } from '@/stays/conflicts';
import { addDays, dayIn, defaultOptionExpiry, formatDayMonth, formatRange, nightsBetween, timeIn, todayIn, zonedDateTimeToIso } from '@/stays/dates';
import { buildStayPatch, editValuesOf, minorToLira } from '@/stays/editStay';
import { stayKey } from '@/stays/keys';
import { callUrl, whatsAppUrl } from '@/stays/phone';
import { shareText } from '@/stays/share';
import { bookingScopeFits, stayActions, type CancelReason } from '@/stays/stayActions';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useStayMutation } from '@/stays/useStayMutation';
import { stayKind } from '@/stays/visual';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ConflictNotice } from '@/ui/ConflictNotice';
import { DateField } from '@/ui/DateField';
import { ErrorText } from '@/ui/ErrorText';
import { StatusBadge } from '@/ui/StatusBadge';
import { DismissKeyboard } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import { TimeField } from '@/ui/TimeField';
import { UndoBar } from '@/ui/UndoBar';
import { roomLabel } from '@/stays/roomLabel';

type Stay = components['schemas']['StayDetail'];
type Pension = components['schemas']['PensionDto'];

type Op = { run: () => Promise<unknown> };

export default function StayDetailScreen() {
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
  const stay = useQuery({
    queryKey: stayKey(pensionId, stayId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/stays/{sid}', { params: { path: { pid: pensionId, sid: stayId } } })),
    enabled: pensionId !== '' && stayId !== '',
  });
  // Several people share the pension (decision 9): coming back to the screen shows fresh data.
  useRefreshOnFocus(stay.refetch);

  if (!pension.data || !stay.data) {
    const error = pension.error ?? stay.error;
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
  return <Detail pensionId={pensionId} pension={pension.data} stay={stay.data} fetching={stay.isFetching} />;
}

function Detail({ pensionId, pension, stay, fetching }: { pensionId: string; pension: Pension; stay: Stay; fetching: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { edit: canEdit } = useCan();
  const tz = pension.timezone;
  const now = new Date();
  const today = todayIn(tz, now);
  const path = { pid: pensionId, sid: stay.id };

  const mutation = useStayMutation((op: Op) => op.run(), { pensionId, stayId: stay.id });
  const [undo, setUndo] = useState<{ id: number; message: string; stayIds: string[] } | null>(null);
  const undoCount = useRef(0);
  const [optionOpen, setOptionOpen] = useState(false);
  const [optionDay, setOptionDay] = useState('');
  const [optionTime, setOptionTime] = useState('');
  const [extendOpen, setExtendOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);

  const write = (run: () => Promise<unknown>, onDone?: (data: unknown) => void) =>
    mutation.mutate({ run }, { onSuccess: onDone });

  // This room and the booking's other rooms that can arrive today; more than one asks which ones did.
  const targets = checkInTargets(
    [{ stayId: stay.id, roomName: stay.roomName, status: stay.status, checkIn: stay.checkIn }, ...stay.siblings],
    today,
  );
  const checkInStays = (stayIds: string[]) =>
    write(async () =>
      unwrap(await api.POST('/api/pensions/{pid}/stays/check-in', { params: { path: { pid: pensionId } }, body: { stayIds } })),
    );
  const checkIn = () => (targets.length > 1 ? setCheckInOpen(true) : checkInStays([stay.id]));
  const confirmCheckIn = (stayIds: string[]) => {
    setCheckInOpen(false);
    checkInStays(stayIds);
  };
  const confirmOption = () =>
    write(async () => unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/confirm', { params: { path } })));
  const setPayment = (received: boolean) =>
    write(async () => unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/payment', { params: { path }, body: { received } })));

  const openOptionExpiry = () => {
    if (optionOpen) {
      setOptionOpen(false);
      return;
    }
    const expiry = defaultOptionExpiry(tz, stay.checkIn, now);
    setOptionDay(dayIn(expiry, tz));
    setOptionTime(timeIn(expiry, tz));
    setOptionOpen(true);
  };
  const saveOptionExpiry = () => {
    const optionExpiresAt = zonedDateTimeToIso(optionDay, optionTime, tz);
    write(
      async () => unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/option-expiry', { params: { path }, body: { optionExpiresAt } })),
      () => setOptionOpen(false),
    );
  };

  const openDeposit = () => {
    mutation.reset(); // the editor shows only its own save's error
    setDepositOpen(true);
  };
  // Only the deposit fields go out; a stale stay comes back as STAY_CHANGED and the editor keeps what was typed.
  const saveDeposit = (depositReceived: boolean, depositAmount: string) => {
    const body = buildStayPatch(stay, { ...editValuesOf(stay), depositReceived, depositAmount, depositTracking: true });
    if (!body) {
      setDepositOpen(false);
      return;
    }
    write(
      async () => unwrap(await api.PATCH('/api/pensions/{pid}/stays/{sid}', { params: { path }, body })),
      () => setDepositOpen(false),
    );
  };

  const cancel = (reason: CancelReason, scope: 'STAY' | 'BOOKING') =>
    write(
      async () => unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/cancel', { params: { path }, body: { reason, scope } })),
      (data) => {
        undoCount.current += 1;
        const { cancelledStayIds } = data as components['schemas']['CancelResponse'];
        // A fresh id per cancel restarts the bar even when the message is the same.
        setUndo({ id: undoCount.current, message: t(`stays.cancelDone.${reason}`), stayIds: cancelledStayIds });
      },
    );
  const askCancel = (reason: CancelReason, confirmTitle: string) => {
    const keep = { text: t('common.cancel'), style: 'cancel' as const };
    // Decision 13: with other live rooms the owner picks the scope; the choice is also the confirmation.
    const buttons = bookingScopeFits(reason, stay.siblings)
      ? [
          keep,
          { text: t('stays.scopeStay'), onPress: () => cancel(reason, 'STAY') },
          { text: t('stays.scopeBooking'), style: 'destructive' as const, onPress: () => cancel(reason, 'BOOKING') },
        ]
      : [keep, { text: confirmTitle, style: 'destructive' as const, onPress: () => cancel(reason, 'STAY') }];
    Alert.alert(t(`stays.cancelTitle.${reason}`), t('stays.cancelMessage'), buttons);
  };
  // Decision 4: the absolute new departure is sent, so a manual retry after STAY_CHANGED is safe.
  // Only a later day: shortening belongs to the edit screen, never to a mis-tap here.
  const extendTo = (day: string) => {
    if (day <= stay.checkOut) return;
    write(
      async () =>
        unwrap(await api.PATCH('/api/pensions/{pid}/stays/{sid}', { params: { path }, body: { checkOut: day, overrideOptions: false } })),
      () => setExtendOpen(false),
    );
  };
  const restore = (stayIds: string[]) => {
    setUndo(null);
    mutation.mutate({ run: async () => unwrap(await api.POST('/api/pensions/{pid}/stays/restore', { params: { path: { pid: pensionId } }, body: { stayIds } })) });
  };

  const openUrl = (url: string) => {
    // No dialer (e.g. a tablet) or no browser: nothing useful to add for the owner.
    Linking.openURL(url).catch(() => undefined);
  };
  const phone = stay.guest.phone ?? '';
  const askPhone = () =>
    Alert.alert(phone, undefined, [
      { text: t('stays.call'), onPress: () => openUrl(callUrl(phone)) },
      { text: t('stays.whatsApp'), onPress: () => openUrl(whatsAppUrl(phone)) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  const share = () => {
    // Every live room of the booking in one message (spec 5.7).
    const all = [
      { name: stay.roomName, guestCount: stay.guestCount, checkIn: stay.checkIn, checkOut: stay.checkOut, status: stay.status },
      ...stay.siblings.map((s) => ({ name: s.roomName, guestCount: s.guestCount, checkIn: s.checkIn, checkOut: s.checkOut, status: s.status })),
    ];
    const live = all.filter((r) => r.status !== 'CANCELLED');
    const rooms = live.length > 0 ? live : all.slice(0, 1);
    const checkInDay = rooms.reduce((d, r) => (r.checkIn < d ? r.checkIn : d), rooms[0].checkIn);
    const checkOutDay = rooms.reduce((d, r) => (r.checkOut > d ? r.checkOut : d), rooms[0].checkOut);
    void Share.share({
      message: shareText({ pensionName: pension.name, locationUrl: pension.locationUrl, checkIn: checkInDay, checkOut: checkOutDay, rooms }, t),
    });
  };

  const actions = stayActions(stay, { today, now, canEdit });
  // After a write the buttons wait for the re-read stay.
  const busy = mutation.isPending || fetching;
  const kind = stayKind(stay, today, now);

  // The latest refusal. A refused undo explains who took the room; the stay stays cancelled.
  const error = mutation.error;
  const apiError = error instanceof ApiError ? error : null;
  let notice: string[] = [];
  if (apiError?.problem && apiError.code === 'STAY_CONFLICT') notice = conflictLines(apiError.problem, t, stay.checkIn);
  else if (apiError?.problem && apiError.code === 'OPTION_HELD') notice = optionHeldLines(apiError.problem, t, tz);

  const at = (iso: string) => `${formatDayMonth(dayIn(iso, tz))} ${timeIn(iso, tz)}`;
  const minor = stay.depositAmountMinor;
  const deposit = stay.depositReceived
    ? minor != null
      ? new Intl.NumberFormat('tr-TR', {
          style: 'currency',
          currency: stay.currency ?? 'TRY',
          minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
        }).format(minor / 100)
      : t('stays.received')
    : t('stays.notReceived');

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={stay.guest.name}
          accessibilityHint={t('stays.guestHint')}
          onPress={() => router.push(`/guests/${stay.guest.id}`)}
          style={styles.guestLink}>
          <Text style={[styles.name, { color: colors.text }]}>{stay.guest.name}</Text>
        </Pressable>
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
        {stay.guest.note ? <Text style={{ color: colors.textMuted }}>{stay.guest.note}</Text> : null}

        <StatusBadge kind={kind} />
        <Text style={[styles.room, { color: colors.text }]}>{t('stays.roomTitle', { room: roomLabel(stay.roomName) })}</Text>
        <View style={styles.row}>
          <Text style={{ color: colors.text }}>{formatRange(stay.checkIn, stay.checkOut)}</Text>
          <Text style={{ color: colors.text }}>{t('stays.nights', { count: nightsBetween(stay.checkIn, stay.checkOut) })}</Text>
          <Text style={{ color: colors.text }}>{t('stays.guestsValue', { count: stay.guestCount })}</Text>
        </View>
        {stay.status === 'OPTION' && stay.optionExpiresAt ? (
          <Text style={{ color: colors.text }}>{t('stays.optionUntil', { until: at(stay.optionExpiresAt) })}</Text>
        ) : null}
        <Text style={{ color: stay.paymentReceived ? colors.text : colors.danger }}>
          {t('stays.payment', { state: stay.paymentReceived ? t('stays.received') : t('stays.notReceived') })}
        </Text>
        {pension.depositTracking && stay.status !== 'CANCELLED' ? (
          <View style={styles.depositRow}>
            <Text style={[styles.depositText, { color: colors.text }]}>{t('stays.deposit', { state: deposit })}</Text>
            {canEdit ? (
              <Button
                title={stay.depositReceived ? t('stays.depositChange') : t('stays.depositAdd')}
                variant="secondary"
                disabled={busy}
                onPress={openDeposit}
              />
            ) : null}
          </View>
        ) : null}

        {stay.siblings.length > 0 ? (
          <View style={styles.siblings}>
            <Text style={[styles.section, { color: colors.textMuted }]}>{t('stays.otherRooms')}</Text>
            {stay.siblings.map((s) => {
              const title = t('stays.roomTitle', { room: roomLabel(s.roomName) });
              const line = t('stays.siblingLine', { range: formatRange(s.checkIn, s.checkOut), count: s.guestCount });
              const label = t(`stays.kind.${stayKind(s, today, now)}`);
              return (
                <Pressable
                  key={s.stayId}
                  accessibilityRole="button"
                  accessibilityLabel={`${title}, ${line}, ${label}`}
                  onPress={() => router.push(`/stays/${s.stayId}`)}
                  style={[styles.sibling, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                  <Text style={[styles.siblingTitle, { color: colors.text }]}>{title}</Text>
                  <Text style={{ color: colors.textMuted }}>{`${line} · ${label}`}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {notice.length > 0 ? <ConflictNotice lines={notice} /> : null}
        {error && notice.length === 0 ? <ErrorText message={errorMessage(error, t)} /> : null}

        <View style={styles.actions}>
          {actions.map((action) => {
            switch (action) {
              case 'checkIn':
                return <Button key={action} title={t('stays.action.checkIn')} disabled={busy} onPress={checkIn} />;
              case 'payment':
                return (
                  <Button
                    key={action}
                    title={stay.paymentReceived ? t('stays.action.paymentNotReceived') : t('stays.action.paymentReceived')}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => setPayment(!stay.paymentReceived)}
                  />
                );
              case 'confirmOption':
                return <Button key={action} title={t('stays.action.confirmOption')} disabled={busy} onPress={confirmOption} />;
              case 'extendOption':
                return (
                  <View key={action} style={styles.panel}>
                    <Button title={t('stays.action.extendOption')} variant="secondary" disabled={busy} onPress={openOptionExpiry} />
                    {optionOpen ? (
                      <>
                        <DateField label={t('stays.optionUntilDay')} value={optionDay} minimumDay={today} onChange={setOptionDay} />
                        <TimeField label={t('stays.optionUntilTime')} value={optionTime} onChange={setOptionTime} />
                        <Button title={t('stays.action.saveOptionExpiry')} disabled={busy} onPress={saveOptionExpiry} />
                      </>
                    ) : null}
                  </View>
                );
              case 'releaseOption':
                return (
                  <Button
                    key={action}
                    title={t('stays.action.releaseOption')}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => askCancel('OPTION_RELEASED', t('stays.action.releaseOption'))}
                  />
                );
              case 'noShow':
                return (
                  <Button
                    key={action}
                    title={t('stays.action.noShow')}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => askCancel('NO_SHOW', t('stays.action.noShow'))}
                  />
                );
              case 'cancel':
                return (
                  <Button
                    key={action}
                    title={t('stays.action.cancel')}
                    variant="danger"
                    disabled={busy}
                    onPress={() => askCancel('CANCELLED', t('stays.action.cancel'))}
                  />
                );
              case 'share':
                return <Button key={action} title={t('stays.action.share')} variant="secondary" onPress={share} />;
              case 'extend':
                return (
                  <View key={action} style={styles.panel}>
                    <Button title={t('stays.action.extend')} variant="secondary" disabled={busy} onPress={() => setExtendOpen((o) => !o)} />
                    {extendOpen ? (
                      <>
                        <Button
                          title={t('stays.action.plusOneNight')}
                          disabled={busy}
                          onPress={() => extendTo(addDays(stay.checkOut, 1))}
                        />
                        <DateField
                          label={t('stays.newCheckOut')}
                          value={stay.checkOut}
                          minimumDay={addDays(stay.checkOut, 1)}
                          disabled={busy}
                          onChange={extendTo}
                        />
                      </>
                    ) : null}
                  </View>
                );
              case 'edit':
                return (
                  <Button
                    key={action}
                    title={t('stays.action.edit')}
                    variant="secondary"
                    onPress={() => router.push(`/stays/${stay.id}/edit`)}
                  />
                );
              default:
                return null;
            }
          })}
        </View>

        {stay.lastChange ? (
          <Text style={[styles.lastChange, { color: colors.textMuted }]}>
            {t('stays.lastChange', { name: stay.lastChange.userName, when: at(stay.lastChange.at) })}
          </Text>
        ) : null}
      </ScrollView>
      <CheckInSheet
        visible={checkInOpen}
        targets={targets}
        initiallyChecked={targets.map((r) => r.stayId)}
        onConfirm={confirmCheckIn}
        onClose={() => setCheckInOpen(false)}
      />
      <DepositEditor
        visible={depositOpen}
        stay={stay}
        busy={busy}
        error={depositOpen ? error : null}
        onSave={saveDeposit}
        onClose={() => setDepositOpen(false)}
      />
      {undo ? (
        <View style={styles.undo}>
          <UndoBar id={undo.id} message={undo.message} onUndo={() => restore(undo.stayIds)} onHide={() => setUndo(null)} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

type DepositEditorProps = {
  visible: boolean;
  stay: Stay;
  busy: boolean;
  error: Error | null;
  onSave: (depositReceived: boolean, depositAmount: string) => void;
  onClose: () => void;
};

/** Small bottom window: "Kapora alındı" switch and the amount. */
function DepositEditor({ visible, onClose, ...rest }: DepositEditorProps) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
        <DismissKeyboard style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Mounted per opening, so it starts from the stay every time. */}
          {visible ? <DepositForm onClose={onClose} {...rest} /> : null}
        </DismissKeyboard>
      </View>
    </Modal>
  );
}

function DepositForm({ stay, busy, error, onSave, onClose }: Omit<DepositEditorProps, 'visible'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  // Opened to add or change a received deposit, so the switch starts on; turning it off marks it not received.
  const [received, setReceived] = useState(true);
  const [amount, setAmount] = useState(stay.depositAmountMinor != null ? minorToLira(stay.depositAmountMinor) : '');
  const amountOk = !received || amount.trim() === '' || liraToMinor(amount) !== null;
  return (
    <>
      <View style={styles.switchRow}>
        <Text style={[styles.depositText, { color: colors.text }]}>{t('stays.depositSwitch')}</Text>
        <Switch accessibilityLabel={t('stays.depositSwitch')} value={received} onValueChange={setReceived} />
      </View>
      {received ? (
        <TextField
          label={t('stays.depositAmount')}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          maxLength={12}
          error={amountOk ? undefined : t('stays.depositInvalid')}
        />
      ) : null}
      {error ? <ErrorText message={errorMessage(error, t)} /> : null}
      <Button title={t('common.save')} disabled={busy || !amountOk} onPress={() => onSave(received, amount)} />
      <Button title={t('common.cancel')} variant="secondary" onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: 16, gap: 12 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  guestLink: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  name: { fontSize: 22, fontWeight: '700' },
  phone: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  phoneText: { fontSize: 18, textDecorationLine: 'underline' },
  room: { fontSize: 18, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  section: { fontSize: 14 },
  siblings: { gap: 8 },
  sibling: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 4, minHeight: 48 },
  siblingTitle: { fontSize: 16, fontWeight: '600' },
  actions: { gap: 8 },
  panel: { gap: 8 },
  lastChange: { fontSize: 13 },
  undo: { paddingHorizontal: 16, paddingBottom: 8 },
  depositRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  depositText: { flex: 1, fontSize: 16 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  sheet: { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 32, gap: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
});
