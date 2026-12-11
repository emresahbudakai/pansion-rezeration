import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession, useCan } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { useStructure } from '@/settings/useStructure';
import { addDays, formatDay, formatMonths, todayIn } from '@/stays/dates';
import { DayRooms } from '@/stays/DayRooms';
import { occupancyKey } from '@/stays/keys';
import { OccupancyGrid, type OccupancyGridHandle } from '@/stays/OccupancyGrid';
import { OccupancySearch } from '@/stays/OccupancySearch';
import { occupancyView, type OccupancyView } from '@/stays/occupancyView';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Fab } from '@/ui/Fab';
import { IconButton } from '@/ui/IconButton';
import { IconToggle } from '@/ui/IconToggle';
import { Pill } from '@/ui/Pill';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';

// The window loaded at once (backend max 31); it scrolls sideways.
const DAYS = 30;

export default function Occupancy() {
  const { t } = useTranslation();
  const router = useRouter();
  const { edit } = useCan();
  const [view, setView] = useState<OccupancyView>('table');
  // The window start of Çizelge and Gün; null = "the window starting today" (stays correct if the app is open past midnight).
  // Kept here so the header's Bugün pill can reset it; opening the search resets it.
  const [shifted, setShifted] = useState<string | null>(null);
  const grid = useRef<OccupancyGridHandle>(null);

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

  // Opening the search (a tap or a late stored-view read) drops a shifted window.
  // Adjusted during render (not in an effect), so no frame shows the old window.
  if (view === 'search' && shifted !== null) setShifted(null);

  const choose = (v: OccupancyView) => {
    userChose.current = true;
    setView(v);
    // Ignored on purpose: failing to remember the choice only loses a preference.
    occupancyView.set(v).catch(() => {});
  };
  const goToday = () => {
    setShifted(null);
    grid.current?.scrollToStart();
  };

  return (
    // Çizelge and Gün scroll inside themselves (fixed date row); the search is a plain page.
    <Screen scroll={view === 'search'}>
      <ScreenHeader
        title={t('tabs.occupancy')}
        right={
          <View style={styles.headerRight}>
            {view !== 'search' ? <Pill title={t('occupancy.today')} onPress={goToday} /> : null}
            <IconToggle<OccupancyView>
              accessibilityLabel={t('occupancy.views')}
              options={[
                { key: 'table', icon: 'viewRows', label: t('occupancy.viewTable') },
                { key: 'day', icon: 'viewBoxes', label: t('occupancy.viewDay') },
                { key: 'search', icon: 'search', label: t('occupancy.viewSearch') },
              ]}
              value={view}
              onChange={choose}
            />
          </View>
        }
      />
      {view === 'search' ? (
        <OccupancySearch />
      ) : (
        <Period view={view} shifted={shifted} setShifted={setShifted} grid={grid} />
      )}
      {view !== 'search' && edit ? (
        <Fab accessibilityLabel={t('stays.newTitle')} onPress={() => router.push('/stays/new')} />
      ) : null}
    </Screen>
  );
}

/** 30 days of stays with the arrows to the next 30, drawn as Çizelge or Gün. */
function Period({
  view,
  shifted,
  setShifted,
  grid,
}: {
  view: 'table' | 'day';
  shifted: string | null;
  setShifted: (from: string | null) => void;
  grid: RefObject<OccupancyGridHandle | null>;
}) {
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
          fullWidth
          onPress={() => {
            void pension.refetch();
            void structure.refetch();
            void occupancy.refetch();
          }}
        />
      </>
    ) : (
      <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
    );
  }

  const shift = (days: number) => {
    setShifted(addDays(from, days));
    grid.current?.scrollToStart();
  };

  const shared = {
    ref: grid,
    groups: structure.data.groups,
    stays: occupancy.data.stays,
    from,
    days: DAYS,
    today,
    canEdit: edit,
    stale: occupancy.isPlaceholderData,
  };
  const openStay = (stayId: string) => router.push(`/stays/${stayId}`);
  const book = (roomId: string, day: string) => router.push(`/stays/new?roomId=${roomId}&checkIn=${day}`);

  return (
    <View style={styles.fill}>
      <View style={styles.periodBar}>
        <IconButton icon="chevronLeft" accessibilityLabel={t('occupancy.prevPeriod')} onPress={() => shift(-DAYS)} />
        {/* Shows the month(s); a screen reader hears the exact 30-day range. */}
        <Text
          accessibilityRole="header"
          accessibilityLabel={`${formatDay(from)} – ${formatDay(addDays(from, DAYS - 1))}`}
          style={[type.bodyStrong, styles.periodTitle, { color: colors.text }]}>
          {formatMonths(from, addDays(from, DAYS - 1))}
        </Text>
        <IconButton icon="chevronRight" accessibilityLabel={t('occupancy.nextPeriod')} onPress={() => shift(DAYS)} />
      </View>
      {error ? <ErrorText message={errorMessage(error, t)} /> : null}
      {view === 'table' ? (
        <OccupancyGrid {...shared} onBarPress={openStay} onEmptyCellPress={book} />
      ) : (
        <DayRooms {...shared} onStayPress={openStay} onFreeRoomPress={book} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fill: { flex: 1, gap: space.sm },
  periodBar: { flexDirection: 'row', alignItems: 'center' },
  periodTitle: { flex: 1, textAlign: 'center' },
});
