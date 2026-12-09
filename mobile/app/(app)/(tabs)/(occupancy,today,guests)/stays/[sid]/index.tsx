import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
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
import { bookingScopeFits, stayActions, type Action, type CancelReason } from '@/stays/stayActions';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useStayMutation } from '@/stays/useStayMutation';
import { stayKind } from '@/stays/visual';
import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { ActionTile, ActionTileRow } from '@/ui/ActionTile';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConflictNotice } from '@/ui/ConflictNotice';
import { DateField } from '@/ui/DateField';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { SectionHeader } from '@/ui/SectionHeader';
import { Sheet } from '@/ui/Sheet';
import { StatusBadge } from '@/ui/StatusBadge';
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
          <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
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

  const releaseOption = () => askCancel('OPTION_RELEASED', t('stays.action.releaseOption'));
  const markNoShow = () => askCancel('NO_SHOW', t('stays.action.noShow'));
  const renderAction = (action: Action, variant: 'primary' | 'secondary') => {
    switch (action) {
      case 'checkIn':
        return <Button key={action} title={t('stays.action.checkIn')} variant={variant} fullWidth disabled={busy} onPress={checkIn} />;
      case 'payment':
        return (
          <Button
            key={action}
            title={stay.paymentReceived ? t('stays.action.paymentNotReceived') : t('stays.action.paymentReceived')}
            variant={variant}
            fullWidth
            disabled={busy}
            onPress={() => setPayment(!stay.paymentReceived)}
          />
        );
      case 'confirmOption':
        return <Button key={action} title={t('stays.action.confirmOption')} variant={variant} fullWidth disabled={busy} onPress={confirmOption} />;
      case 'extendOption':
        return (
          <View key={action} style={styles.panel}>
            <Button title={t('stays.action.extendOption')} variant={variant} fullWidth disabled={busy} onPress={openOptionExpiry} />
            {optionOpen ? (
              <>
                <DateField label={t('stays.optionUntilDay')} value={optionDay} minimumDay={today} onChange={setOptionDay} />
                <TimeField label={t('stays.optionUntilTime')} value={optionTime} onChange={setOptionTime} />
                <Button title={t('stays.action.saveOptionExpiry')} fullWidth disabled={busy} onPress={saveOptionExpiry} />
              </>
            ) : null}
          </View>
        );
      case 'releaseOption':
        return (
          <Button
            key={action}
            title={t('stays.action.releaseOption')}
            variant={variant}
            fullWidth
            disabled={busy}
            onPress={releaseOption}
          />
        );
      case 'noShow':
        return (
          <Button
            key={action}
            title={t('stays.action.noShow')}
            variant={variant}
            fullWidth
            disabled={busy}
            onPress={markNoShow}
          />
        );
      case 'extend':
        return (
          <View key={action} style={styles.panel}>
            <Button title={t('stays.action.extend')} variant={variant} fullWidth disabled={busy} onPress={() => setExtendOpen((o) => !o)} />
            {extendOpen ? (
              <>
                <Button title={t('stays.action.plusOneNight')} fullWidth disabled={busy} onPress={() => extendTo(addDays(stay.checkOut, 1))} />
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
            variant={variant}
            fullWidth
            onPress={() => router.push(`/stays/${stay.id}/edit`)}
          />
        );
      default:
        // 'share' sits in the top row, 'cancel' at the end of the bar.
        return null;
    }
  };
  // The first action is the one filled button at the bottom; the others are outlined, in order, above it.
  const [primary, ...secondary] = actions.filter((a) => a !== 'share' && a !== 'cancel');
  const canCancel = actions.includes('cancel');
  const hasBar = primary !== undefined || canCancel;

  return (
    <SafeAreaView edges={hasBar ? ['left', 'right'] : ['bottom', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
        <View style={styles.header}>
          <Avatar name={stay.guest.name} size={52} />
          <View style={styles.headerText}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={stay.guest.name}
              accessibilityHint={t('stays.guestHint')}
              onPress={() => router.push(`/guests/${stay.guest.id}`)}
              style={styles.guestLink}>
              <Text style={[type.heading, { color: colors.text }]}>{stay.guest.name}</Text>
            </Pressable>
            {phone ? <Text style={[type.body, { color: colors.textMuted }]}>{phone}</Text> : null}
          </View>
        </View>

        <ActionTileRow>
          {phone ? <ActionTile icon="call" label={t('stays.call')} onPress={() => openUrl(callUrl(phone))} /> : null}
          {phone ? <ActionTile icon="whatsapp" label={t('stays.whatsApp')} onPress={() => openUrl(whatsAppUrl(phone))} /> : null}
          <ActionTile icon="share" label={t('stays.action.share')} onPress={share} />
        </ActionTileRow>

        <Card>
          <View style={styles.cardTitle}>
            <Text style={[type.subheading, styles.grow, { color: colors.text }]}>{t('stays.roomTitle', { room: roomLabel(stay.roomName) })}</Text>
            <StatusBadge kind={kind} />
          </View>
          <InfoRow label={t('stays.dates')}>
            <Text style={[type.body, styles.value, { color: colors.text }]}>
              <Text>{formatRange(stay.checkIn, stay.checkOut)}</Text>
              {' · '}
              <Text>{t('stays.nights', { count: nightsBetween(stay.checkIn, stay.checkOut) })}</Text>
            </Text>
          </InfoRow>
          <InfoRow label={t('stays.guests')}>
            <Text style={[type.body, styles.value, { color: colors.text }]}>{t('stays.guestsValue', { count: stay.guestCount })}</Text>
          </InfoRow>
          {stay.status === 'OPTION' && stay.optionExpiresAt ? (
            <View style={[styles.line, { borderTopColor: colors.border }]}>
              <Text style={[type.body, { color: colors.text }]}>{t('stays.optionUntil', { until: at(stay.optionExpiresAt) })}</Text>
            </View>
          ) : null}
          {stay.guest.note ? (
            <InfoRow label={t('stays.note')}>
              <Text style={[type.body, styles.value, { color: colors.text }]}>{stay.guest.note}</Text>
            </InfoRow>
          ) : null}
        </Card>

        <Card>
          {pension.depositTracking && stay.status !== 'CANCELLED' ? (
            <View style={styles.depositRow}>
              <Text style={[type.body, styles.grow, { color: colors.text }]}>{t('stays.deposit', { state: deposit })}</Text>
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
          <View style={[styles.line, pension.depositTracking && stay.status !== 'CANCELLED' && { borderTopColor: colors.border }]}>
            <Text style={[stay.paymentReceived ? type.body : type.bodyStrong, { color: stay.paymentReceived ? colors.text : colors.danger }]}>
              {t('stays.payment', { state: stay.paymentReceived ? t('stays.received') : t('stays.notReceived') })}
            </Text>
          </View>
        </Card>

        {stay.siblings.length > 0 ? (
          <View style={styles.siblings}>
            <SectionHeader title={t('stays.otherRooms')} />
            {stay.siblings.map((s) => {
              const title = t('stays.roomTitle', { room: roomLabel(s.roomName) });
              const line = t('stays.siblingLine', { range: formatRange(s.checkIn, s.checkOut), count: s.guestCount });
              const label = t(`stays.kind.${stayKind(s, today, now)}`);
              return (
                <ListRow
                  key={s.stayId}
                  title={title}
                  subtitle={`${line} · ${label}`}
                  accessibilityLabel={`${title}, ${line}, ${label}`}
                  onPress={() => router.push(`/stays/${s.stayId}`)}
                />
              );
            })}
          </View>
        ) : null}

        {notice.length > 0 ? <ConflictNotice lines={notice} /> : null}
        {error && notice.length === 0 ? <ErrorText message={errorMessage(error, t)} /> : null}

        {secondary.length > 0 ? <View style={styles.actions}>{secondary.map((a) => renderAction(a, 'secondary'))}</View> : null}

        {stay.lastChange ? (
          <Text style={[type.caption, { color: colors.textMuted }]}>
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
      {hasBar ? (
        <ActionBar>
          {primary !== undefined ? renderAction(primary, 'primary') : null}
          {canCancel ? (
            <Button
              title={t('stays.action.cancel')}
              variant="danger"
              fullWidth
              disabled={busy}
              onPress={() => askCancel('CANCELLED', t('stays.action.cancel'))}
            />
          ) : null}
        </ActionBar>
      ) : null}
    </SafeAreaView>
  );
}

/** A "label · value" line of a detail card, with a divider above. */
function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, styles.infoRow, { borderTopColor: colors.border }]}>
      <Text style={[type.body, { color: colors.textMuted }]}>{label}</Text>
      {children}
    </View>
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
  return (
    <Sheet visible={visible} onClose={onClose}>
      {/* Mounted per opening, so it starts from the stay every time. */}
      {visible ? <DepositForm onClose={onClose} {...rest} /> : null}
    </Sheet>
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
        <Text style={[type.subheading, styles.grow, { color: colors.text }]}>{t('stays.depositSwitch')}</Text>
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
      <Button title={t('common.save')} fullWidth disabled={busy || !amountOk} onPress={() => onSave(received, amount)} />
      <Button title={t('common.cancel')} variant="secondary" fullWidth onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: space.lg, gap: space.md },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  guestLink: { minHeight: hit.min, justifyContent: 'center', alignSelf: 'flex-start' },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.sm },
  grow: { flex: 1 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'transparent', paddingVertical: space.sm },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md },
  value: { flexShrink: 1, textAlign: 'right' },
  siblings: { gap: space.sm },
  actions: { gap: space.sm },
  panel: { gap: space.sm },
  undo: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  depositRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hit.min },
});
