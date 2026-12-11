import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, PixelRatio, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { boxName } from '@/stays/barText';
import { CheckInSheet } from '@/stays/CheckInSheet';
import { canCheckIn, checkInTargets } from '@/stays/checkInTargets';
import { addDays, formatDayMonth, formatDayMonthWeekday } from '@/stays/dates';
import { todayKey } from '@/stays/keys';
import { callUrl, whatsAppUrl } from '@/stays/phone';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { useRefreshOnFocus } from '@/stays/useRefreshOnFocus';
import { useStayMutation } from '@/stays/useStayMutation';
import { stayKind } from '@/stays/visual';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Action } from '@/ui/ActionButtons';
import { BoxGrid, boxTextWidth, type Box } from '@/ui/BoxGrid';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { FAB_SIZE, Fab } from '@/ui/Fab';
import { NumberTabs } from '@/ui/NumberTabs';
import { ScreenHeader } from '@/ui/ScreenHeader';

type Item = components['schemas']['TodayItem'];
type Section = 'arrivals' | 'departures';
type Tab = Section | 'free';

const isSection = (value: string | undefined): value is Section => value === 'arrivals' || value === 'departures';

// The names are in the 15 px style; boxName measures the 13 px one.
const NAME_SCALE = type.bodyStrong.fontSize / type.bar.fontSize;

/** '9 Aralık' over 'Salı', for the pension's day ('2026-12-09') once loaded, else for the device's date. */
function headerDate(day: string | undefined): string {
  const [y, m, d] = day ? day.split('-').map(Number) : [];
  const date = day ? new Date(y, m - 1, d, 12) : new Date();
  const weekday = date.toLocaleDateString('tr-TR', { weekday: 'long' });
  const dayMonth = date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return `${dayMonth}\n${weekday}`;
}

// `section` (arrivals | departures) comes from notification taps: it picks the tab that is shown.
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

  // Free rooms for tonight (one guest fits any room); a failure only shows in its own tab.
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
  useRefreshOnFocus(() => (day ? freeRooms.refetch() : undefined));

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

  // The shown tab survives refetches; a new notification tap forces it, also on an already mounted screen.
  const [shownTab, setShownTab] = useState<Tab>(isSection(section) ? section : 'arrivals');
  // The stay whose actions are open.
  const [openId, setOpenId] = useState<string | null>(null);
  const show = (next: Tab) => {
    setShownTab(next);
    setOpenId(null);
  };
  const tap = `${section}|${n}`; // n: a new value per notification tap
  const [seenTap, setSeenTap] = useState(tap);
  if (tap !== seenTap) {
    setSeenTap(tap);
    if (isSection(section)) show(section);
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
  // Missed guests first.
  const arrivals = data ? [...data.attention.overdueArrivals, ...data.arrivals] : [];
  // An expired option that arrives today is in both lists: shown once, among the arrivals.
  const expired = data ? data.attention.expiredOptions.filter((e) => !data.arrivals.some((a) => a.stayId === e.stayId)) : [];
  // Unpaid first (they are the ones to collect from); the order within each group is kept.
  const departures = data ? [...data.departuresTomorrow].sort((a, b) => Number(a.paymentReceived) - Number(b.paymentReceived)) : [];

  const checkIn = (item: Item, shown: Item[]) => {
    const targets = checkInTargets(
      shown.filter((i) => i.bookingId === item.bookingId),
      data?.date ?? '',
    );
    if (targets.length > 1) setPick(targets);
    else void checkInStays([item.stayId]);
  };

  const openUrl = (url: string) => {
    // No dialer (e.g. a tablet) or no browser: nothing useful to add for the owner.
    Linking.openURL(url).catch(() => undefined);
  };

  const { width } = useWindowDimensions();
  const fontScale = PixelRatio.getFontScale();
  const textWidth = boxTextWidth(width, fontScale);

  const tagOf = (item: Item, date: string): Box['tag'] => {
    switch (stayKind(item, date, new Date())) {
      case 'overdue':
        return {
          text: item.checkIn === addDays(date, -1) ? t('today.missedYesterday') : t('today.missedOn', { day: formatDayMonth(item.checkIn) }),
          tone: 'attention',
        };
      case 'optionExpired':
        return { text: t('today.optionExpired'), tone: 'attention' };
      case 'option':
        return { text: t('stays.kind.option'), tone: 'option' };
      default:
        return undefined;
    }
  };

  /** A stay as a box; `shown`: the stays of its tab, where the other rooms of its booking are looked up. */
  const stayBox = (item: Item, date: string, shown: Item[], departing: boolean): Box => {
    const room = roomLabel(item.roomName);
    const unmarked = canCheckIn(item.status, item.checkIn, date);
    const tag: Box['tag'] = departing
      ? { text: t(item.paymentReceived ? 'today.paid' : 'today.unpaid'), tone: item.paymentReceived ? 'done' : 'unpaid' }
      : tagOf(item, date);
    const stayText = t('occupancy.barDetail', {
      people: t('stays.guestsValue', { count: item.guestCount }),
      nights: t('stays.nights', { count: item.nights }),
    });
    const last: Box['lines'][number] = departing
      ? unmarked
        ? { text: t('today.notCheckedIn'), tone: 'attention' }
        : { text: t('today.leavesTomorrow') }
      : {
          text:
            item.checkIn > date
              ? t('today.checkInDay', { day: formatDayMonthWeekday(item.checkIn) })
              : t('occupancy.checkOut', { day: formatDayMonthWeekday(item.checkOut) }),
        };
    const action = (title: string, icon: Action['icon'], onPress: () => void, disabled = false): Action => ({
      title,
      accessibilityLabel: t('today.buttonLabel', { action: title, room, guest: item.guestName }),
      icon,
      onPress,
      disabled,
    });
    const phone = item.guestPhone;
    const busy = busyIds.includes(item.stayId);
    return {
      key: item.stayId,
      plate: item.roomName.trim(),
      plateTone: !departing && (tag?.tone === 'attention' || tag?.tone === 'option') ? tag.tone : 'plain',
      tag,
      title: boxName(item.guestName, textWidth, fontScale * NAME_SCALE),
      lines: [{ text: stayText }, last],
      accessibilityLabel: [room, item.guestName, stayText, last.text, ...(tag ? [tag.text] : [])].join(', '),
      onPress: () => setOpenId((id) => (id === item.stayId ? null : item.stayId)),
      actions: [
        ...(phone
          ? [
              action(t('stays.call'), 'call', () => openUrl(callUrl(phone))),
              action(t('stays.whatsApp'), 'whatsapp', () => openUrl(whatsAppUrl(phone))),
            ]
          : []),
        action(t('today.details'), 'details', () => router.push(`/stays/${item.stayId}`)),
        ...(canEdit && unmarked ? [action(t('today.checkIn'), 'arrived', () => checkIn(item, shown), busy)] : []),
        ...(canEdit && departing && !item.paymentReceived
          ? [action(t('today.paymentReceived'), 'cash', () => void paymentReceived(item), busy)]
          : []),
      ],
    };
  };

  const heading = (text: string, color = colors.text) => (
    <Text accessibilityRole="header" style={[type.subheading, { color }]}>
      {text}
    </Text>
  );
  const nothing = (text: string) => <Text style={[type.body, { color: colors.textMuted }]}>{text}</Text>;
  const loadError = (error: Error, retry: () => void) => (
    <>
      <ErrorText message={errorMessage(error, t)} />
      <Button title={t('common.retry')} variant="secondary" fullWidth onPress={retry} />
    </>
  );
  const loading = <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>;

  let body: ReactNode;
  if (!data) {
    body = today.error ? loadError(today.error, () => void today.refetch()) : loading;
  } else if (shownTab === 'arrivals') {
    const shown = [...arrivals, ...expired];
    const boxes = (items: Item[]) => <BoxGrid openKey={openId} boxes={items.map((item) => stayBox(item, data.date, shown, false))} />;
    body = (
      <>
        {expired.length > 0 ? (
          <>
            {heading(t('today.expiredOptions'), colors.status.attention.color)}
            {boxes(expired)}
            {heading(t('today.arrivalsToday'))}
          </>
        ) : null}
        {arrivals.length > 0 ? boxes(arrivals) : nothing(t('today.noArrivals'))}
      </>
    );
  } else if (shownTab === 'departures') {
    body =
      departures.length > 0 ? (
        <BoxGrid openKey={openId} boxes={departures.map((item) => stayBox(item, data.date, departures, true))} />
      ) : (
        nothing(t('today.noDepartures'))
      );
  } else if (!freeRooms.data) {
    body = freeRooms.error ? loadError(freeRooms.error, () => void freeRooms.refetch()) : loading;
  } else if (freeRooms.data.rooms.length === 0) {
    body = nothing(t('today.noFreeRooms'));
  } else {
    body = (
      <BoxGrid
        boxes={freeRooms.data.rooms.map((room) => ({
          key: room.roomId,
          plate: room.name.trim(),
          icon: canEdit ? 'add' : undefined,
          title: t('today.freeTonight'),
          lines: [{ text: bedsLabel(room.beds) }],
          accessibilityLabel: canEdit
            ? t('today.newBookingLabel', { room: roomLabel(room.name), beds: bedsLabel(room.beds) })
            : [roomLabel(room.name), bedsLabel(room.beds), t('today.freeTonight')].join(', '),
          onPress: canEdit ? () => router.push(`/stays/new?roomId=${room.roomId}&checkIn=${data.date}`) : undefined,
        }))}
      />
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <ScreenHeader title={t('tabs.today')} right={<Text style={[type.caption, styles.date, { color: colors.textMuted }]}>{headerDate(data?.date)}</Text>} />
        <NumberTabs<Tab>
          options={[
            { key: 'arrivals', label: t('today.arrivals'), value: data && arrivals.length },
            { key: 'departures', label: t('today.departures'), value: data && departures.length },
            { key: 'free', label: t('today.freeRooms'), value: freeRooms.data?.rooms.length },
          ]}
          value={shownTab}
          onChange={show}
        />
      </View>
      <ScrollView
        testID="today-scroll"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
        {data && today.isRefetchError ? <ErrorText message={errorMessage(today.error, t)} /> : null}
        {writeError ? <ErrorText message={errorMessage(writeError, t)} /> : null}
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { padding: space.lg, gap: space.md },
  date: { textAlign: 'right' },
  content: { padding: space.lg, gap: space.sm, paddingTop: space.xs, paddingBottom: FAB_SIZE + space.lg * 2 },
});
