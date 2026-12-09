import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession, useCan } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { useStructure } from '@/settings/useStructure';
import { addDays, formatDay, formatMonths, todayIn } from '@/stays/dates';
import { occupancyKey } from '@/stays/keys';
import { OccupancyGrid, type OccupancyGridHandle } from '@/stays/OccupancyGrid';
import { OccupancySearch } from '@/stays/OccupancySearch';
import { occupancyView, type OccupancyView } from '@/stays/occupancyView';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Fab } from '@/ui/Fab';
import { Icon, type IconName } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Segmented } from '@/ui/Segmented';

// The window loaded at once (backend max 31); five days fit on screen, the rest scroll sideways.
const DAYS = 30;

export default function Occupancy() {
  const { t } = useTranslation();
  const router = useRouter();
  const { edit } = useCan();
  const [view, setView] = useState<OccupancyView>('table');
  // The table's window start; null = "the window starting today" (stays correct if the app is open past midnight).
  // Kept here so the header's Bugün pill can reset it; leaving the table resets it, as before.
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

  const choose = (v: OccupancyView) => {
    userChose.current = true;
    setView(v);
    if (v !== 'table') setShifted(null);
    // Ignored on purpose: failing to remember the choice only loses a preference.
    occupancyView.set(v).catch(() => {});
  };
  const goToday = () => {
    setShifted(null);
    grid.current?.scrollToStart();
  };

  return (
    <Screen>
      <ScreenHeader
        title={t('tabs.occupancy')}
        right={view === 'table' ? <Pill title={t('occupancy.today')} onPress={goToday} /> : null}
      />
      <Segmented
        accessibilityLabel={t('occupancy.views')}
        options={[
          { key: 'table', label: t('occupancy.viewTable') },
          { key: 'search', label: t('occupancy.viewSearch') },
        ]}
        value={view}
        onChange={(key) => choose(key as OccupancyView)}
      />
      {view === 'table' ? (
        <WeekTable shifted={shifted} setShifted={setShifted} grid={grid} />
      ) : (
        <OccupancySearch />
      )}
      {view === 'table' && edit ? (
        <Fab accessibilityLabel={t('stays.newTitle')} onPress={() => router.push('/stays/new')} />
      ) : null}
    </Screen>
  );
}

function WeekTable({
  shifted,
  setShifted,
  grid,
}: {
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

  return (
    <View style={styles.fill}>
      <View style={styles.periodBar}>
        <Arrow icon="chevronLeft" label={t('occupancy.prevPeriod')} onPress={() => shift(-DAYS)} />
        {/* Shows the month(s); a screen reader hears the exact 30-day range. */}
        <Text
          accessibilityRole="header"
          accessibilityLabel={`${formatDay(from)} – ${formatDay(addDays(from, DAYS - 1))}`}
          style={[type.bodyStrong, styles.periodTitle, { color: colors.text }]}>
          {formatMonths(from, addDays(from, DAYS - 1))}
        </Text>
        <Arrow icon="chevronRight" label={t('occupancy.nextPeriod')} onPress={() => shift(DAYS)} />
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

/** The Bugün action in the header: a soft pill, 48 dp tall to touch. */
function Pill({ title, onPress }: { title: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.touch}>
      <View style={[styles.pill, { backgroundColor: colors.primarySoft }]}>
        <Text style={[type.bodyStrong, { color: colors.onPrimarySoft }]}>{title}</Text>
      </View>
    </Pressable>
  );
}

/** ‹ / › of the 30-day window: a 48 dp touch area around a small square. */
function Arrow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.touch}>
      <View style={[styles.arrow, { backgroundColor: colors.surface }]}>
        <Icon name={icon} size={20} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const ARROW = 36;

const styles = StyleSheet.create({
  fill: { flex: 1, gap: space.sm },
  periodBar: { flexDirection: 'row', alignItems: 'center' },
  periodTitle: { flex: 1, textAlign: 'center' },
  touch: { minWidth: hit.min, minHeight: hit.min, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs },
  arrow: { width: ARROW, height: ARROW, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
