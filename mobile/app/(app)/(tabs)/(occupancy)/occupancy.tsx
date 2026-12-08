import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession, useCan } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { useStructure } from '@/settings/useStructure';
import { addDays, formatDay, todayIn } from '@/stays/dates';
import { occupancyKey } from '@/stays/keys';
import { OccupancyGrid, type OccupancyGridHandle } from '@/stays/OccupancyGrid';
import { OccupancySearch } from '@/stays/OccupancySearch';
import { occupancyView, type OccupancyView } from '@/stays/occupancyView';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';

// The window loaded at once (backend max 31); five days fit on screen, the rest scroll sideways.
const DAYS = 30;

export default function Occupancy() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [view, setView] = useState<OccupancyView>('table');

  // A tap before the stored value arrives must win over the late read.
  const userChose = useRef(false);

  useEffect(() => {
    let alive = true;
    occupancyView
      .get()
      .then((v) => alive && !userChose.current && setView(v))
      // Ignored on purpose: the view is a UI preference; without it the table is the default.
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const choose = (v: OccupancyView) => {
    userChose.current = true;
    setView(v);
    // Ignored on purpose: failing to remember the choice only loses a preference.
    occupancyView.set(v).catch(() => {});
  };

  return (
    <Screen>
      <View accessibilityRole="tablist" accessibilityLabel={t('occupancy.views')} style={styles.toggle}>
        {(['table', 'search'] as const).map((v) => {
          const selected = view === v;
          return (
            <Pressable
              key={v}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => choose(v)}
              style={[
                styles.toggleItem,
                { borderColor: colors.primary, backgroundColor: selected ? colors.primary : 'transparent' },
              ]}>
              <Text style={{ color: selected ? colors.onPrimary : colors.primary, fontWeight: '600' }}>
                {t(v === 'table' ? 'occupancy.viewTable' : 'occupancy.viewSearch')}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {view === 'table' ? (
        <WeekTable />
      ) : (
        <OccupancySearch />
      )}
    </Screen>
  );
}

function WeekTable() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { activePensionId } = useSession();
  const { edit } = useCan();
  const pensionId = activePensionId ?? '';
  const structure = useStructure();
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () => unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const timezone = pension.data?.timezone;
  const today = timezone ? todayIn(timezone) : null;
  // null = "the window starting today"; stays correct if the app is open past midnight.
  const [shifted, setShifted] = useState<string | null>(null);
  const grid = useRef<OccupancyGridHandle>(null);
  const from = shifted ?? today;

  const occupancy = useQuery({
    queryKey: occupancyKey(pensionId, from ?? ''),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/pensions/{pid}/occupancy', {
          params: { path: { pid: pensionId }, query: { from: from ?? '', days: DAYS } },
        }),
      ),
    enabled: pensionId !== '' && from !== null,
    placeholderData: keepPreviousData,
  });
  useRefreshOnFocus(occupancy.refetch);

  const error = pension.error ?? structure.error ?? occupancy.error;
  if (!from || !today || !structure.data || !occupancy.data) {
    return error ? (
      <>
        <ErrorText message={errorMessage(error, t)} />
        <Button
          title={t('common.retry')}
          variant="secondary"
          onPress={() => {
            void pension.refetch();
            void structure.refetch();
            void occupancy.refetch();
          }}
        />
      </>
    ) : (
      <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
    );
  }

  const shift = (days: number) => {
    setShifted(addDays(from, days));
    grid.current?.scrollToStart();
  };
  const goToday = () => {
    setShifted(null);
    grid.current?.scrollToStart();
  };

  return (
    <View style={styles.fill}>
      <Text accessibilityRole="header" style={[styles.weekTitle, { color: colors.text }]}>
        {`${formatDay(from)} – ${formatDay(addDays(from, DAYS - 1))}`}
      </Text>
      <View style={styles.weekBar}>
        <Button title="‹" variant="secondary" accessibilityLabel={t('occupancy.prevPeriod')} onPress={() => shift(-DAYS)} />
        <Button title="›" variant="secondary" accessibilityLabel={t('occupancy.nextPeriod')} onPress={() => shift(DAYS)} />
        <Button title={t('occupancy.today')} variant="secondary" onPress={goToday} />
      </View>
      {error ? <ErrorText message={errorMessage(error, t)} /> : null}
      <OccupancyGrid
        ref={grid}
        groups={structure.data.groups}
        stays={occupancy.data.stays}
        from={from}
        days={DAYS}
        today={today}
        canEdit={edit}
        stale={occupancy.isPlaceholderData}
        onBarPress={(stayId) => router.push(`/stays/${stayId}`)}
        onEmptyCellPress={(roomId, day) => router.push(`/stays/new?roomId=${roomId}&checkIn=${day}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, gap: 8 },
  toggle: { flexDirection: 'row', gap: 8 },
  toggleItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderWidth: 1, borderRadius: 8 },
  weekBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  weekTitle: { textAlign: 'center', fontWeight: '600' },
});
