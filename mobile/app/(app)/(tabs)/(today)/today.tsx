import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { CheckInSheet } from '@/stays/CheckInSheet';
import { canCheckIn, checkInTargets } from '@/stays/checkInTargets';
import { addDays } from '@/stays/dates';
import { todayKey } from '@/stays/keys';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useStayMutation } from '@/stays/useStayMutation';
import { stayKind } from '@/stays/visual';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ErrorText } from '@/ui/ErrorText';
import { FAB_SIZE, Fab } from '@/ui/Fab';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Segmented } from '@/ui/Segmented';
import { FILL, StatusBadge } from '@/ui/StatusBadge';
import { UndoBar } from '@/ui/UndoBar';
import { roomLabel } from '@/stays/roomLabel';

type Item = components['schemas']['TodayItem'];
type Section = 'arrivals' | 'departures';

const isSection = (value: string | undefined): value is Section => value === 'arrivals' || value === 'departures';

/** 'Salı · 9 Aralık' for the pension's day ('2026-12-09') once loaded, else for the device's date. */
function dateOverline(day: string | undefined): string {
  const [y, m, d] = day ? day.split('-').map(Number) : [];
  const date = day ? new Date(y, m - 1, d, 12) : new Date();
  const weekday = date.toLocaleDateString('tr-TR', { weekday: 'long' });
  const dayMonth = date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return `${weekday} · ${dayMonth}`;
}

// `section` (arrivals | departures) comes from notification taps: it picks the segment that is shown.
export default function Today() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { edit: canEdit } = useCan();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const { section, n } = useLocalSearchParams<{ section?: string; n?: string }>();

  const today = useQuery({
    queryKey: todayKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}/today', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  // Several people share the pension: coming back to the tab shows fresh data.
  useRefreshOnFocus(today.refetch);

  // Free rooms for tonight (one guest fits any room); a failure only hides the summary box.
  const day = today.data?.date;
  const freeRooms = useQuery({
    queryKey: ['availability', pensionId, day, 'tonight'],
    queryFn: async () =>
      unwrap(
        await api.GET('/api/pensions/{pid}/availability', {
          params: { path: { pid: pensionId }, query: { checkIn: day ?? '', checkOut: addDays(day ?? '', 1), guests: 1 } },
        }),
      ),
    enabled: pensionId !== '' && day !== undefined,
  });

  const mutation = useStayMutation((run: () => Promise<unknown>) => run(), { pensionId });
  const path = (stayId: string) => ({ pid: pensionId, sid: stayId });
  // Only the rows being written are locked, until the refetch brings the changed ones; the others stay as they are.
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [writeError, setWriteError] = useState<Error | null>(null);
  const write = async (stayIds: string[], run: () => Promise<unknown>, onDone?: () => void) => {
    setWriteError(null);
    setBusyIds((ids) => [...ids, ...stayIds]);
    try {
      await mutation.mutateAsync(run);
      onDone?.();
      // Joins the refetch the write has just started.
      await today.refetch({ cancelRefetch: false });
    } catch (e) {
      setWriteError(e as Error);
    } finally {
      setBusyIds((ids) => ids.filter((id) => !stayIds.includes(id)));
    }
  };
  const [undo, setUndo] = useState<{ id: number; stayIds: string[] } | null>(null);
  const checkInStays = (stayIds: string[]) =>
    write(
      stayIds,
      async () => unwrap(await api.POST('/api/pensions/{pid}/stays/check-in', { params: { path: { pid: pensionId } }, body: { stayIds } })),
      // A new id restarts the bar's timer when one is still showing.
      () => setUndo((u) => ({ id: (u?.id ?? 0) + 1, stayIds })),
    );
  const undoCheckIn = (stayIds: string[]) => {
    setUndo(null);
    void write(stayIds, async () =>
      unwrap(await api.POST('/api/pensions/{pid}/stays/undo-check-in', { params: { path: { pid: pensionId } }, body: { stayIds } })),
    );
  };
  const paymentReceived = (item: Item) =>
    write([item.stayId], async () =>
      unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/payment', { params: { path: path(item.stayId) }, body: { received: true } })),
    );

  // The shown segment survives refetches; a new notification tap forces it, also on an already mounted tab.
  const [segment, setSegment] = useState<Section>(isSection(section) ? section : 'arrivals');
  const tap = `${section}|${n}`; // n: a new value per notification tap
  const [seenTap, setSeenTap] = useState(tap);
  if (tap !== seenTap) {
    setSeenTap(tap);
    if (isSection(section)) setSegment(section);
  }
  // Geldi on a row: the shown rooms of the same booking that can arrive; several open the picker.
  const [pick, setPick] = useState<{ stayId: string; roomName: string }[] | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([today.refetch(), day ? freeRooms.refetch() : undefined]);
    } finally {
      setRefreshing(false);
    }
  };

  const data = today.data;
  const attention = data ? [...data.attention.overdueArrivals, ...data.attention.expiredOptions] : [];
  // Unpaid first (they are the ones to collect from); the order within each group is kept.
  const departures = data ? [...data.departuresTomorrow].sort((a, b) => Number(a.paymentReceived) - Number(b.paymentReceived)) : [];

  const arrivalsShown = data ? [...data.attention.overdueArrivals, ...data.arrivals] : [];
  const checkIn = (item: Item, shown: Item[]) => {
    const targets = checkInTargets(
      shown.filter((i) => i.bookingId === item.bookingId),
      data?.date ?? '',
    );
    if (targets.length > 1) setPick(targets);
    else void checkInStays([item.stayId]);
  };

  const row = (item: Item, buttons: { title: string; onPress: () => void }[] = [], showPayment = false, note?: string) => {
    const people = t('stays.guestsValue', { count: item.guestCount });
    const nights = t('stays.nights', { count: item.nights });
    const kind = stayKind(item, data?.date ?? '', new Date());
    const badge = kind !== 'confirmed' && !(showPayment && kind === 'checkedIn');
    const hasTags = badge || showPayment || note;
    const shownButtons = canEdit ? buttons : [];
    return (
      <Card key={item.stayId} testID="today-card" onPress={() => router.push(`/stays/${item.stayId}`)} style={styles.card}>
        <View style={styles.head}>
          <Avatar name={item.guestName} kind={FILL[kind]} />
          <View style={styles.texts}>
            <Text style={[type.bodyStrong, { color: colors.text }]}>
              {t('today.rowTitle', { room: roomLabel(item.roomName), guest: item.guestName })}
            </Text>
            <Text style={[type.caption, { color: colors.textMuted }]}>{t('today.rowSubtitle', { people, nights })}</Text>
          </View>
        </View>
        {hasTags ? (
          <View style={styles.tags}>
            {/* A departing guest has obviously arrived: the "Geldi ✓" badge is replaced by the payment state. */}
            {badge ? <StatusBadge kind={kind} /> : null}
            {showPayment ? (
              <Text
                style={[type.bodyStrong, { color: item.paymentReceived ? colors.status.checkedIn.color : colors.status.unpaid.color }]}>
                {item.paymentReceived ? t('today.paid') : t('today.unpaid')}
              </Text>
            ) : null}
            {note ? <Text style={[type.caption, { color: colors.status.attention.color }]}>{note}</Text> : null}
          </View>
        ) : null}
        {shownButtons.length > 0 ? (
          <View style={styles.buttons}>
            {shownButtons.map((button) => (
              <View key={button.title} style={styles.buttonCell}>
                <Button
                  title={button.title}
                  accessibilityLabel={t('today.buttonLabel', { action: button.title, room: roomLabel(item.roomName), guest: item.guestName })}
                  disabled={busyIds.includes(item.stayId)}
                  fullWidth
                  compact
                  onPress={button.onPress}
                />
              </View>
            ))}
          </View>
        ) : null}
      </Card>
    );
  };

  let body: ReactNode;
  if (!data) {
    body = today.error ? (
      <>
        <ErrorText message={errorMessage(today.error, t)} />
        <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void today.refetch()} />
      </>
    ) : (
      <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
    );
  } else {
    body = (
      <>
        {today.isRefetchError ? <ErrorText message={errorMessage(today.error, t)} /> : null}
        {writeError ? <ErrorText message={errorMessage(writeError, t)} /> : null}
        {segment === 'arrivals' ? (
          <>
            {attention.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.attentionHeading}>
                  <Text importantForAccessibility="no" style={[type.heading, { color: colors.status.attention.color }]}>
                    {colors.status.attention.icon}
                  </Text>
                  <Text accessibilityRole="header" style={[type.heading, { color: colors.status.attention.color }]}>
                    {t('today.attention')}
                  </Text>
                </View>
                {data.attention.overdueArrivals.map((item) =>
                  row(item, [{ title: t('today.checkIn'), onPress: () => checkIn(item, arrivalsShown) }]),
                )}
                {data.attention.expiredOptions.map((item) => row(item))}
              </View>
            ) : null}

            <View testID="today-section-arrivals" style={styles.section}>
              <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
                {t('today.arrivals')}
              </Text>
              {data.arrivals.length === 0 ? (
                <Text style={[type.body, { color: colors.textMuted }]}>{t('today.noArrivals')}</Text>
              ) : (
                data.arrivals.map((item) =>
                  row(item, canCheckIn(item.status, item.checkIn, data.date)
                    ? [{ title: t('today.checkIn'), onPress: () => checkIn(item, arrivalsShown) }]
                    : []),
                )
              )}
            </View>
          </>
        ) : (
          <View testID="today-section-departures" style={styles.section}>
            <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
              {t('today.departures')}
            </Text>
            {departures.length === 0 ? (
              <Text style={[type.body, { color: colors.textMuted }]}>{t('today.noDepartures')}</Text>
            ) : (
              departures.map((item) => {
                const unmarked = canCheckIn(item.status, item.checkIn, data.date);
                const buttons = [
                  ...(unmarked ? [{ title: t('today.checkIn'), onPress: () => checkIn(item, departures) }] : []),
                  ...(item.paymentReceived ? [] : [{ title: t('today.paymentReceived'), onPress: () => void paymentReceived(item) }]),
                ];
                return row(item, buttons, true, unmarked ? t('today.notCheckedIn') : undefined);
              })
            )}
          </View>
        )}
      </>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <ScreenHeader overline={dateOverline(data?.date)} title={t('tabs.today')} />
        <View style={styles.summary}>
          <SummaryBox value={data?.arrivals.length} label={t('today.summary.arrivals')} accent onPress={() => setSegment('arrivals')} />
          <SummaryBox value={data?.departuresTomorrow.length} label={t('today.summary.departures')} onPress={() => setSegment('departures')} />
          {freeRooms.data ? <SummaryBox value={freeRooms.data.rooms.length} label={t('today.summary.freeRooms')} /> : null}
        </View>
        <Segmented
          options={[
            { key: 'arrivals', label: t('today.segmentArrivals') },
            { key: 'departures', label: t('today.segmentDepartures') },
          ]}
          value={segment}
          onChange={(key) => setSegment(key as Section)}
        />
      </View>
      <ScrollView
        testID="today-scroll"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
        {body}
      </ScrollView>
      {canEdit ? <Fab accessibilityLabel={t('stays.newTitle')} onPress={() => router.push('/stays/new')} /> : null}
      {undo ? (
        <View style={styles.undo}>
          <UndoBar id={undo.id} message={t('today.checkInDone')} onUndo={() => undoCheckIn(undo.stayIds)} onHide={() => setUndo(null)} />
        </View>
      ) : null}
      <CheckInSheet
        visible={pick !== null}
        targets={pick ?? []}
        initiallyChecked={(pick ?? []).map((r) => r.stayId)}
        onConfirm={(stayIds) => {
          setPick(null);
          void checkInStays(stayIds);
        }}
        onClose={() => setPick(null)}
      />
    </SafeAreaView>
  );
}

/** A tile with a number; with `onPress` it is a button (here: shows that segment below). */
function SummaryBox({ value, label, accent, onPress }: { value?: number; label: string; accent?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.box} onPress={onPress}>
      <Text style={[type.heading, { color: accent ? colors.primary : colors.text }]}>{value ?? '–'}</Text>
      <Text style={[type.caption, { color: colors.textMuted }]}>{label}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { padding: space.lg, gap: space.md },
  summary: { flexDirection: 'row', gap: space.sm },
  box: { flex: 1, alignItems: 'center' },
  content: { padding: space.lg, gap: space.lg, paddingTop: space.xs, paddingBottom: FAB_SIZE + space.lg * 2 },
  section: { gap: space.sm },
  // Above the Fab.
  undo: { position: 'absolute', left: space.lg, right: space.lg, bottom: FAB_SIZE + space.lg * 2 },
  attentionHeading: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  card: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  texts: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  buttons: { flexDirection: 'row', gap: space.sm },
  // The padding belongs to the compact button's touch area.
  buttonCell: { flex: 1, paddingVertical: space.xs },
});
