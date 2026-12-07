import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { todayKey } from '@/stays/keys';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useStayMutation } from '@/stays/useStayMutation';
import { stayKind } from '@/stays/visual';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { StatusBadge } from '@/ui/StatusBadge';
import { roomLabel } from '@/stays/roomLabel';

type Item = components['schemas']['TodayItem'];
type Section = 'arrivals' | 'departures';

const isSection = (value: string | undefined): value is Section => value === 'arrivals' || value === 'departures';

// `section` (arrivals | departures) comes from notification taps: the screen scrolls to that section.
export default function Today() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { edit: canEdit } = useCan();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const { section } = useLocalSearchParams<{ section?: string }>();

  const today = useQuery({
    queryKey: todayKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}/today', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  // Several people share the pension: coming back to the tab shows fresh data.
  useRefreshOnFocus(today.refetch);

  const mutation = useStayMutation((run: () => Promise<unknown>) => run(), { pensionId });
  const path = (stayId: string) => ({ pid: pensionId, sid: stayId });
  const checkIn = (item: Item) =>
    mutation.mutate(async () => unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/check-in', { params: { path: path(item.stayId) } })));
  const paymentReceived = (item: Item) =>
    mutation.mutate(async () =>
      unwrap(await api.POST('/api/pensions/{pid}/stays/{sid}/payment', { params: { path: path(item.stayId) }, body: { received: true } })),
    );

  // Scrolling needs the section's y, which is only known after layout; scroll once per requested section.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [ys, setYs] = useState<Partial<Record<Section, number>>>({});
  const scrolledTo = useRef<string | null>(null);
  const target = isSection(section) ? section : null;
  const targetY = target ? ys[target] : undefined;
  // A cleared param (or another section) lets the same section scroll again on its next request.
  useEffect(() => {
    if (scrolledTo.current !== target) scrolledTo.current = null;
  }, [target]);
  useEffect(() => {
    if (!target || targetY === undefined || scrolledTo.current === target) return;
    scrolledTo.current = target;
    scrollRef.current?.scrollTo({ y: targetY, animated: true });
  }, [target, targetY]);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await today.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const data = today.data;
  const attention = data ? [...data.attention.overdueArrivals, ...data.attention.expiredOptions] : [];
  // Unpaid first (they are the ones to collect from); the order within each group is kept.
  const departures = data ? [...data.departuresTomorrow].sort((a, b) => Number(a.paymentReceived) - Number(b.paymentReceived)) : [];
  // After a write the rows stay locked until the refetch brings the changed ones.
  const busy = mutation.isPending || today.isFetching;

  const row = (item: Item, button?: { title: string; onPress: () => void }, showUnpaid = false) => {
    const people = t('stays.guestsValue', { count: item.guestCount });
    const nights = t('stays.nights', { count: item.nights });
    const kind = stayKind(item, data?.date ?? '', new Date());
    return (
      <ListRow
        key={item.stayId}
        title={t('today.rowTitle', { room: roomLabel(item.roomName), guest: item.guestName })}
        subtitle={t('today.rowSubtitle', { people, nights })}
        onPress={() => router.push(`/stays/${item.stayId}`)}
        right={
          <View style={styles.right}>
            {kind !== 'confirmed' ? <StatusBadge kind={kind} /> : null}
            {showUnpaid && !item.paymentReceived ? (
              <Text accessibilityLabel={t('today.unpaid')} style={[styles.unpaid, { color: colors.status.unpaid.color }]}>
                {colors.status.unpaid.icon}
              </Text>
            ) : null}
            {canEdit && button ? (
              <Button
                title={button.title}
                accessibilityLabel={t('today.buttonLabel', { action: button.title, room: roomLabel(item.roomName), guest: item.guestName })}
                disabled={busy}
                onPress={button.onPress}
              />
            ) : null}
          </View>
        }
      />
    );
  };

  let body: ReactNode;
  if (!data) {
    body = today.error ? (
      <>
        <ErrorText message={errorMessage(today.error, t)} />
        <Button title={t('common.retry')} variant="secondary" onPress={() => void today.refetch()} />
      </>
    ) : (
      <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
    );
  } else {
    body = (
      <>
        {today.isRefetchError ? <ErrorText message={errorMessage(today.error, t)} /> : null}
        {mutation.error ? <ErrorText message={errorMessage(mutation.error, t)} /> : null}
        {attention.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.attentionHeading}>
              <Text importantForAccessibility="no" style={[styles.heading, { color: colors.status.attention.color }]}>
                {colors.status.attention.icon}
              </Text>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.status.attention.color }]}>
                {t('today.attention')}
              </Text>
            </View>
            {data.attention.overdueArrivals.map((item) => row(item, { title: t('today.checkIn'), onPress: () => checkIn(item) }))}
            {data.attention.expiredOptions.map((item) => row(item))}
          </View>
        ) : null}

        <View
          testID="today-section-arrivals"
          style={styles.section}
          onLayout={(e) => setYs((prev) => ({ ...prev, arrivals: e.nativeEvent.layout.y }))}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
            {t('today.arrivals')}
          </Text>
          {data.arrivals.length === 0 ? (
            <Text style={{ color: colors.textMuted }}>{t('today.noArrivals')}</Text>
          ) : (
            data.arrivals.map((item) =>
              row(item, item.status === 'CONFIRMED' ? { title: t('today.checkIn'), onPress: () => checkIn(item) } : undefined),
            )
          )}
        </View>

        <View
          testID="today-section-departures"
          style={styles.section}
          onLayout={(e) => setYs((prev) => ({ ...prev, departures: e.nativeEvent.layout.y }))}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
            {t('today.departures')}
          </Text>
          {departures.length === 0 ? (
            <Text style={{ color: colors.textMuted }}>{t('today.noDepartures')}</Text>
          ) : (
            departures.map((item) =>
              row(item, item.paymentReceived ? undefined : { title: t('today.paymentReceived'), onPress: () => paymentReceived(item) }, true),
            )
          )}
        </View>
      </>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scrollRef}
        testID="today-scroll"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  section: { gap: 8 },
  attentionHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heading: { fontSize: 18, fontWeight: '700' },
  right: { alignItems: 'flex-end', gap: 6 },
  unpaid: { fontSize: 20, fontWeight: '700' },
});
