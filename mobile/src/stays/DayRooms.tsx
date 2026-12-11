import { useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';

import { barLook } from './barLook';
import { boxName } from './barText';
import { daysFrom, formatDay, formatDayMonth, formatDayNumber, formatRange, formatWeekday, nightsBetween } from './dates';
import { GridLegend } from './GridLegend';
import { barAt, freeCounts, layoutBars, type Bar, type OccupancyStay } from './layoutBars';
import { freeText, legendKinds, type GridGroup, type GridRoom, type OccupancyGridHandle } from './OccupancyGrid';
import { roomLabel } from './roomLabel';
import { stayKind } from './visual';

const DAYS_SHOWN = 7;
const COLUMNS = 3;

type Props = {
  groups: GridGroup[];
  stays: OccupancyStay[];
  from: string;
  days: number;
  today: string;
  canEdit: boolean;
  /** The shown stays belong to another window (a new one is loading): dim the rooms and ignore taps. */
  stale?: boolean;
  onStayPress: (stayId: string) => void;
  onFreeRoomPress: (roomId: string, day: string) => void;
  ref?: Ref<OccupancyGridHandle>;
};

/** One day, every room as a box: who is in and until when, or how long it stays free. The strip on top picks the day. */
export function DayRooms({ groups, stays, from, days, today, canEdit, stale = false, onStayPress, onFreeRoomPress, ref }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? window.width;
  const strip = useRef<ScrollViewInstance>(null);
  // The picked day as a column of the window; another window starts at its first day again.
  const [picked, setPicked] = useState({ from, col: 0 });
  const col = picked.from === from ? picked.col : 0;

  useImperativeHandle(ref, () => ({
    scrollToStart: () => {
      setPicked({ from, col: 0 });
      strip.current?.scrollTo({ x: 0, animated: false });
    },
  }));

  const columns = useMemo(() => daysFrom(from, days), [from, days]);
  const bars = useMemo(() => layoutBars(stays, from, days), [stays, from, days]);
  const roomIds = useMemo(() => groups.flatMap((g) => g.rooms.map((r) => r.id)), [groups]);
  const free = useMemo(() => freeCounts(roomIds, bars, days), [roomIds, bars, days]);
  const now = new Date();
  const day = columns[col];

  // A large font gets wider boxes.
  const fontScale = PixelRatio.getFontScale();
  const perRow = fontScale > 1.2 ? COLUMNS - 1 : COLUMNS;
  const boxWidth = Math.floor((width - space.sm * (perRow - 1)) / perRow);
  const dayWidth = (width - space.sm * (DAYS_SHOWN - 1)) / DAYS_SHOWN;

  return (
    <View style={styles.fill} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <View>
        <ScrollView ref={strip} testID="day-strip" horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.strip}>
            {columns.map((d, i) => {
              const selected = i === col;
              const isToday = d === today;
              const taken = roomIds.length === 0 ? 0 : (roomIds.length - free[i]) / roomIds.length;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={[formatDay(d), ...(isToday ? [t('occupancy.today')] : []), freeText(free[i], t)].join(', ')}
                  accessibilityState={{ selected }}
                  onPress={() => setPicked({ from, col: i })}
                  style={[styles.day, { width: dayWidth, backgroundColor: selected ? colors.primary : colors.surface }]}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[type.caption, { color: selected ? colors.onPrimary : colors.textMuted }]}>
                    {isToday ? t('occupancy.today') : formatWeekday(d)}
                  </Text>
                  <Text numberOfLines={1} style={[type.subheading, { color: selected ? colors.onPrimary : colors.text }]}>
                    {formatDayNumber(d)}
                  </Text>
                  {/* How full the day is. */}
                  <View style={[styles.meter, { backgroundColor: selected ? colors.status.checkedIn.fill : colors.surfaceAlt }]}>
                    <View
                      style={[
                        styles.meterFill,
                        { width: `${taken * 100}%`, backgroundColor: selected ? colors.onPrimary : colors.status.checkedIn.fill },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
      <ScrollView testID="day-rooms" style={stale && styles.stale} contentContainerStyle={styles.content}>
        {groups.map((group) => (
          <View key={group.id} style={styles.group}>
            {group.isDefault ? null : (
              <View style={styles.groupHead}>
                <Text accessibilityRole="header" style={[type.bodyStrong, styles.grow, { color: colors.text }]}>
                  {group.name}
                </Text>
                <Text style={[type.caption, { color: colors.textMuted }]}>
                  {t('occupancy.freeShort', { count: group.rooms.filter((r) => !barAt(bars.get(r.id), col)).length })}
                </Text>
              </View>
            )}
            <View style={styles.boxes}>
              {group.rooms.map((room) => {
                const bar = barAt(bars.get(room.id), col);
                return bar ? (
                  <StayBox
                    key={room.id}
                    room={room}
                    stay={bar.stay}
                    width={boxWidth}
                    fontScale={fontScale}
                    today={today}
                    now={now}
                    disabled={stale}
                    onPress={onStayPress}
                  />
                ) : (
                  <FreeBox
                    key={room.id}
                    room={room}
                    nights={freeNights(bars.get(room.id), col, days)}
                    width={boxWidth}
                    canEdit={canEdit}
                    disabled={stale}
                    onPress={() => onFreeRoomPress(room.id, day)}
                  />
                );
              })}
            </View>
          </View>
        ))}
        <GridLegend kinds={legendKinds(stays, from, today, now)} />
      </ScrollView>
    </View>
  );
}

/** '15 Ara Sal' */
const dayText = (day: string) => `${formatDayMonth(day)} ${formatWeekday(day)}`;

/** Nights until the next guest comes on `until`; null: nobody before the window ends, so it is at least that many. */
function freeNights(roomBars: Bar[] | undefined, col: number, days: number): { count: number; until: string | null } {
  const next = roomBars?.find((b) => b.startCol > col);
  return next ? { count: next.startCol - col, until: next.stay.checkIn } : { count: days - col, until: null };
}

function StayBox({
  room,
  stay,
  width,
  fontScale,
  today,
  now,
  disabled,
  onPress,
}: {
  room: GridRoom;
  stay: OccupancyStay;
  width: number;
  fontScale: number;
  today: string;
  now: Date;
  disabled: boolean;
  onPress: (stayId: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const kind = stayKind(stay, today, now);
  const look = barLook(kind, colors);
  const color = { color: look.textColor };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('stays.barLabel', {
        room: roomLabel(room.name),
        guest: stay.guestName,
        range: formatRange(stay.checkIn, stay.checkOut),
        status: t(`stays.kind.${kind}`),
      })}
      disabled={disabled}
      onPress={() => onPress(stay.stayId)}
      style={[styles.box, { width }, look.box]}>
      <View style={styles.boxHead}>
        <Text numberOfLines={1} style={[type.subheading, styles.grow, color]}>
          {room.name.trim()}
        </Text>
        {look.icon ? <Text style={[type.small, color]}>{look.icon}</Text> : null}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[type.bar, color]}>
        {boxName(stay.guestName, width - BOX_EDGE * 2, fontScale)}
      </Text>
      <Text numberOfLines={1} style={[type.caption, color]}>
        {t('occupancy.barDetail', {
          people: t('stays.guestsValue', { count: stay.guestCount }),
          nights: t('stays.nights', { count: nightsBetween(stay.checkIn, stay.checkOut) }),
        })}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[type.caption, color]}>
        {t('occupancy.checkOut', { day: dayText(stay.checkOut) })}
      </Text>
    </Pressable>
  );
}

function FreeBox({
  room,
  nights,
  width,
  canEdit,
  disabled,
  onPress,
}: {
  room: GridRoom;
  nights: { count: number; until: string | null };
  width: number;
  canEdit: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const length = t(nights.until ? 'stays.nights' : 'occupancy.nightsAtLeast', { count: nights.count });
  return (
    <Pressable
      accessibilityRole={canEdit ? 'button' : undefined}
      accessibilityLabel={t(canEdit ? 'occupancy.newFreeRoomLabel' : 'occupancy.freeRoomLabel', {
        room: roomLabel(room.name),
        nights: length,
      })}
      disabled={!canEdit || disabled}
      onPress={onPress}
      style={[styles.box, { width, backgroundColor: colors.surface, borderColor: colors.primary }]}>
      <View style={styles.boxHead}>
        <Text numberOfLines={1} style={[type.subheading, styles.grow, { color: colors.text }]}>
          {room.name.trim()}
        </Text>
        {canEdit ? <Icon name="add" size={16} color={colors.primary} /> : null}
      </View>
      <Text numberOfLines={1} style={[type.bar, { color: colors.primary }]}>
        {t('occupancy.free')}
      </Text>
      <Text numberOfLines={1} style={[type.caption, { color: colors.textMuted }]}>
        {length}
      </Text>
      {nights.until ? (
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[type.caption, { color: colors.textMuted }]}>
          {t('occupancy.nextGuest', { day: dayText(nights.until) })}
        </Text>
      ) : null}
    </Pressable>
  );
}

const METER = 5;
const BOX_BORDER = 1.5;
// What a box's text loses on each side.
const BOX_EDGE = space.sm + BOX_BORDER;

const styles = StyleSheet.create({
  fill: { flex: 1, gap: space.sm },
  grow: { flex: 1 },
  stale: { opacity: 0.5 },
  strip: { flexDirection: 'row', gap: space.sm },
  day: { alignItems: 'center', gap: space.xs, paddingVertical: space.sm, paddingHorizontal: space.xs, borderRadius: radius.md },
  meter: { alignSelf: 'stretch', height: METER, marginHorizontal: space.xs, borderRadius: radius.pill, overflow: 'hidden' },
  meterFill: { height: METER },
  // Room for the last rows and the legend above the floating "+".
  content: { gap: space.sm, paddingBottom: space.xxl * 3 },
  group: { gap: space.xs },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Every box has an edge of the same width (see-through on a filled one), so the texts line up.
  box: {
    borderRadius: radius.md,
    borderWidth: BOX_BORDER,
    borderColor: 'transparent',
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    overflow: 'hidden',
  },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
