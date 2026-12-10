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
import { Pill } from '@/ui/Pill';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Segmented } from '@/ui/Segmented';
import { FILL, StatusBadge } from '@/ui/StatusBadge';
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
  const write = async (stayIds: string[], run: () => Promise<unknown>) => {
    setWriteError(null);
    setBusyIds((ids) => [...ids, ...stayIds]);
    try {
      await mutation.mutateAsync(run);
      // Joins the refetch the write has just started.
      await today.refetch({ cancelRefetch: false });
    } catch (e) {
      setWriteError(e as Error);
    } finally {
      setBusyIds((ids) => ids.filter((id) => !stayIds.includes(id)));
    }
  };
  const checkInStays = (stayIds: string[]) =>
    write(stayIds, async () =>
      unwrap(await api.POST('/api/pensions/{pid}/stays/check-in', { params: { path: { pid: pensionId } }, body: { stayIds } })),
    );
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

  // Each action sits next to what it is about: Geldi beside the guest, Ödeme alındı beside the payment state.
  const row = (item: Item, { onCheckIn, showPayment = false, note }: { onCheckIn?: () => void; showPayment?: boolean; note?: string } = {}) => {
    const people = t('stays.guestsValue', { count: item.guestCount });
    const nights = t('stays.nights', { count: item.nights });
    const kind = stayKind(item, data?.date ?? '', new Date());
    const badge = kind !== 'confirmed' && !(showPayment && kind === 'checkedIn');
    const hasTags = badge || note;
    const action = (title: string, onPress: () => void) =>
      canEdit ? (
        <Pill
          title={title}
          accessibilityLabel={t('today.buttonLabel', { action: title, room: roomLabel(item.roomName), guest: item.guestName })}
          disabled={busyIds.includes(item.stayId)}
          onPress={onPress}
        />
      ) : null;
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
          {onCheckIn ? action(t('today.checkIn'), onCheckIn) : null}
        </View>
        {hasTags ? (
          <View style={styles.tags}>
            {/* A departing guest has obviously arrived: the "Geldi ✓" badge is replaced by the payment state. */}
            {badge ? <StatusBadge kind={kind} /> : null}
            {note ? <Text style={[type.caption, { color: colors.status.attention.color }]}>{note}</Text> : null}
          </View>
        ) : null}
        {showPayment ? (
          <View style={styles.payment}>
            <Text
              style={[type.bodyStrong, styles.texts, { color: item.paymentReceived ? colors.status.checkedIn.color : colors.status.unpaid.color }]}>
              {item.paymentReceived ? t('today.paid') : t('today.unpaid')}
            </Text>
            {item.paymentReceived ? null : action(t('today.paymentReceived'), () => void paymentReceived(item))}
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
                  row(item, { onCheckIn: () => checkIn(item, arrivalsShown) }),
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
                  row(item, {
                    onCheckIn: canCheckIn(item.status, item.checkIn, data.date) ? () => checkIn(item, arrivalsShown) : undefined,
                  }),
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
                return row(item, {
                  onCheckIn: unmarked ? () => checkIn(item, departures) : undefined,
                  showPayment: true,
                  note: unmarked ? t('today.notCheckedIn') : undefined,
                });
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
          <SummaryBox value={data?.arrivals.length} label={t('today.summary.arrivals')} color={colors.primary} onPress={() => setSegment('arrivals')} />
          <SummaryBox value={data?.departuresTomorrow.length} label={t('today.summary.departures')} color={colors.departure} onPress={() => setSegment('departures')} />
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
function SummaryBox({ value, label, color, onPress }: { value?: number; label: string; color?: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.box} onPress={onPress}>
      <Text style={[type.heading, { color: color ?? colors.text }]}>{value ?? '–'}</Text>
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
  attentionHeading: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  card: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  texts: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  payment: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
