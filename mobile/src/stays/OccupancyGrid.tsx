import { useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { barLook } from './barLook';
import { barText } from './barText';
import { daysFrom, formatDay, formatDayNumber, formatRange, formatWeekday, nightsBetween } from './dates';
import { gridRows, gridSizes, rowHeight, type GridGroup, type GridRoom, type GridRow, type GridSizes } from './gridLayout';
import { GridLegend } from './GridLegend';
import { freeCounts, layoutBars, type Bar, type OccupancyStay } from './layoutBars';
import { stayKind, type StayKind } from './visual';
import { roomLabel } from './roomLabel';

export type { GridGroup, GridRoom };

export type OccupancyGridHandle = {
  /** Back to the first day of the window. */
  scrollToStart: () => void;
};

type Props = {
  groups: GridGroup[];
  stays: OccupancyStay[];
  from: string;
  days: number;
  today: string;
  canEdit: boolean;
  /** The shown stays belong to another window (a new one is loading): dim the grid and ignore taps. */
  stale?: boolean;
  onBarPress: (stayId: string) => void;
  onEmptyCellPress: (roomId: string, day: string) => void;
  ref?: Ref<OccupancyGridHandle>;
};

/**
 * Rooms down, days across. The date header stays on top while scrolling down and the room column stays on the
 * left while scrolling right: a vertical ScrollView holds [room column | horizontal ScrollView of the body], and the
 * header (outside it) follows the body's horizontal offset through a ref, so scrolling never re-renders the grid.
 * Every part takes its sizes from one `gridSizes` object, so rows and columns line up exactly.
 */
export function OccupancyGrid({
  groups,
  stays,
  from,
  days,
  today,
  canEdit,
  stale = false,
  onBarPress,
  onEmptyCellPress,
  ref,
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const window = useWindowDimensions();
  // The grid's own width (inside the screen padding); the window width until the first layout.
  const [width, setWidth] = useState<number | null>(null);
  const fontScale = PixelRatio.getFontScale();
  const gridWidth = width ?? window.width;
  const scale = Math.max(1, fontScale);
  const rooms = useMemo(() => groups.flatMap((g) => g.rooms), [groups]);
  const sizes = useMemo(() => gridSizes(gridWidth, fontScale, rooms.map((r) => r.name)), [gridWidth, fontScale, rooms]);
  const columns = useMemo(() => daysFrom(from, days), [from, days]);
  const bars = useMemo(() => layoutBars(stays, from, days), [stays, from, days]);
  const free = useMemo(() => freeCounts(rooms.map((r) => r.id), bars, days), [rooms, bars, days]);
  const rows = useMemo(() => gridRows(groups), [groups]);
  // Measured kat titles (they wrap on long names / large fonts): the band grows to fit, in the column and the body.
  const [titleHeights, setTitleHeights] = useState<Record<string, number>>({});
  const heightOf = (row: GridRow) =>
    row.kind === 'group'
      ? Math.max(rowHeight(row, sizes), (titleHeights[row.key] ?? 0) + space.xs * 2)
      : rowHeight(row, sizes);
  const onTitleLayout = (key: string, height: number) =>
    setTitleHeights((prev) => (prev[key] === height ? prev : { ...prev, [key]: height }));
  const now = new Date();
  const headerRef = useRef<ScrollViewInstance>(null);
  const bodyRef = useRef<ScrollViewInstance>(null);

  useImperativeHandle(ref, () => ({
    scrollToStart: () => {
      bodyRef.current?.scrollTo({ x: 0, animated: false });
      headerRef.current?.scrollTo({ x: 0, animated: false });
    },
  }));

  const onBodyScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    headerRef.current?.scrollTo({ x: e.nativeEvent.contentOffset.x, animated: false });

  const bodyWidth = sizes.dayWidth * days;
  const { table } = colors;
  const line = { borderColor: table.line };

  return (
    <View style={[styles.fill, stale && styles.stale]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.row, styles.head, { borderBottomColor: colors.border }]}>
        <View testID="grid-corner" style={{ width: sizes.roomColWidth, height: sizes.headerHeight, backgroundColor: table.heads[0] }} />
        <ScrollView ref={headerRef} horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false}>
          <View style={[styles.row, { width: bodyWidth }]}>
            {columns.map((day, col) => {
              const isToday = day === today;
              return (
                <View
                  key={day}
                  accessible
                  accessibilityLabel={[formatDay(day), ...(isToday ? [t('occupancy.today')] : []), freeText(free[col], t)].join(', ')}
                  style={[styles.headCell, line, { width: sizes.dayWidth, height: sizes.headerHeight, backgroundColor: table.heads[col % 2] }]}>
                  <Text numberOfLines={1} style={[type.caption, { color: colors.text }]}>
                    {isToday ? t('occupancy.today') : formatWeekday(day)}
                  </Text>
                  {/* Not collapsable: see IconToggle; the circle moves to another day at midnight. */}
                  <View
                    collapsable={false}
                    testID={isToday ? 'grid-today' : undefined}
                    style={[
                      styles.dayNumber,
                      { width: DAY_CIRCLE * scale, height: DAY_CIRCLE * scale },
                      isToday && { backgroundColor: colors.primary },
                    ]}>
                    <Text style={[type.subheading, { color: isToday ? colors.onPrimary : colors.text }]}>{formatDayNumber(day)}</Text>
                  </View>
                  <Text numberOfLines={1} style={[type.small, { color: free[col] === 0 ? colors.status.attention.color : colors.primary }]}>
                    {free[col] === 0 ? t('occupancy.fullShort') : t('occupancy.freeShort', { count: free[col] })}
                  </Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          {/* Above the day body, so a kat title may run across the whole row. */}
          <View testID="grid-col" style={{ width: sizes.roomColWidth, zIndex: 1 }}>
            {rows.map((row) =>
              row.kind === 'group' ? (
                <View
                  key={row.key}
                  testID={`grid-col-${row.key}`}
                  style={[styles.groupTitle, line, { height: heightOf(row), backgroundColor: table.group }]}>
                  {/* The title spans the column and the days (it overflows the narrow column), so the full kat name
                      shows and stays put while the days scroll sideways under it. Long names wrap. */}
                  <Text
                    accessibilityRole="header"
                    onLayout={(e) => onTitleLayout(row.key, e.nativeEvent.layout.height)}
                    style={[type.bodyStrong, { width: gridWidth - space.sm, color: colors.text }]}>
                    {row.group.name}
                  </Text>
                </View>
              ) : (
                <View
                  key={row.key}
                  testID={`grid-col-${row.key}`}
                  style={[styles.nameCell, line, { height: heightOf(row), backgroundColor: table.cells[row.shaded ? 1 : 0] }]}>
                  <Text numberOfLines={1} accessibilityLabel={roomLabel(row.room.name)} style={[type.subheading, { color: colors.text }]}>
                    {row.room.name.trim()}
                  </Text>
                </View>
              ),
            )}
          </View>
          <ScrollView ref={bodyRef} testID="grid-hscroll" horizontal onScroll={onBodyScroll} scrollEventThrottle={16}>
            <View style={{ width: bodyWidth }}>
              {rows.map((row) =>
                row.kind === 'group' ? (
                  // Keeps the rows level with the room column, where the kat title is.
                  <View key={row.key} testID={`grid-body-${row.key}`} style={[styles.bottomLine, line, { height: heightOf(row), backgroundColor: table.group }]} />
                ) : (
                  <RoomRow
                    key={row.key}
                    testID={`grid-body-${row.key}`}
                    room={row.room}
                    shaded={row.shaded}
                    roomBars={bars.get(row.room.id) ?? []}
                    columns={columns}
                    sizes={sizes}
                    today={today}
                    now={now}
                    canEdit={canEdit}
                    stale={stale}
                    onBarPress={onBarPress}
                    onEmptyCellPress={onEmptyCellPress}
                  />
                ),
              )}
            </View>
          </ScrollView>
        </View>
        <GridLegend kinds={legendKinds(stays, from, today, now)} />
      </ScrollView>
    </View>
  );
}

function RoomRow({
  testID,
  room,
  shaded,
  roomBars,
  columns,
  sizes,
  today,
  now,
  canEdit,
  stale,
  onBarPress,
  onEmptyCellPress,
}: {
  testID: string;
  room: GridRoom;
  shaded: boolean;
  roomBars: Bar[];
  columns: string[];
  sizes: GridSizes;
  today: string;
  now: Date;
  canEdit: boolean;
  stale: boolean;
  onBarPress: (stayId: string) => void;
  onEmptyCellPress: (roomId: string, day: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const taken = occupiedColumns(roomBars);
  const { table } = colors;
  return (
    <View testID={testID} style={[styles.row, { height: sizes.rowHeight }]}>
      {columns.map((day, col) => {
        const covered = taken.has(col);
        const tappable = canEdit && !covered && !stale;
        return (
          <Pressable
            key={day}
            disabled={!tappable}
            // A cell under a bar is not "empty": hide it from screen readers entirely.
            accessible={covered ? false : undefined}
            accessibilityElementsHidden={covered}
            importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
            accessibilityRole={tappable ? 'button' : undefined}
            accessibilityLabel={t(canEdit ? 'stays.emptyCellLabel' : 'stays.freeCellLabel', {
              room: roomLabel(room.name),
              date: formatDay(day),
            })}
            onPress={() => onEmptyCellPress(room.id, day)}
            style={[
              styles.cell,
              { width: sizes.dayWidth, borderColor: table.line, backgroundColor: table.cells[(shaded ? 1 : 0) + (col % 2)] },
            ]}
          />
        );
      })}
      {roomBars.map((bar) => (
        <StayBar
          key={bar.stayId}
          bar={bar}
          roomName={roomLabel(room.name)}
          dayWidth={sizes.dayWidth}
          days={columns.length}
          today={today}
          now={now}
          disabled={stale}
          onPress={onBarPress}
        />
      ))}
    </View>
  );
}

function StayBar({
  bar,
  roomName,
  dayWidth,
  days,
  today,
  now,
  disabled,
  onPress,
}: {
  bar: Bar;
  roomName: string;
  dayWidth: number;
  days: number;
  today: string;
  now: Date;
  disabled: boolean;
  onPress: (stayId: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { stay } = bar;
  const kind = stayKind(stay, today, now);
  const look = barLook(kind, colors);
  const fontScale = PixelRatio.getFontScale();
  const label = t('stays.barLabel', {
    room: roomName,
    guest: stay.guestName,
    range: formatRange(stay.checkIn, stay.checkOut),
    status: t(`stays.kind.${kind}`),
  });
  // A bar runs from the middle of the check-in day to the middle of the check-out day, so a guest leaving and one
  // arriving on the same day meet there, with a small gap. At the window's edge it runs on: square, no gap.
  const endCol = bar.startCol + bar.span;
  const runsOn = endCol === days;
  const left = bar.continuesBefore ? 0 : (bar.startCol + 0.5) * dayWidth + BAR_INSET;
  const right = runsOn ? days * dayWidth : (endCol + 0.5) * dayWidth - BAR_INSET;
  const width = right - left;
  const textWidth = width - space.sm * 2;
  const detail = t('occupancy.barDetail', {
    people: t('stays.guestsValue', { count: stay.guestCount }),
    nights: t('stays.nights', { count: nightsBetween(stay.checkIn, stay.checkOut) }),
  });
  const text = barText(stay.guestName, detail, textWidth, fontScale);
  // The symbol only where it does not cost a piece of the name.
  const iconSpace = ICON_WIDTH * fontScale + space.xs;
  const withIcon = look.icon !== null && barText(stay.guestName, detail, textWidth - iconSpace, fontScale).name === text.name;
  const before = bar.continuesBefore ? 0 : radius.md;
  const after = runsOn ? 0 : radius.md;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => onPress(stay.stayId)}
      style={[
        styles.bar,
        {
          left,
          width,
          borderTopLeftRadius: before,
          borderBottomLeftRadius: before,
          borderTopRightRadius: after,
          borderBottomRightRadius: after,
        },
        look.box,
      ]}>
      <View style={styles.barLine}>
        {withIcon ? (
          <Text importantForAccessibility="no" style={[type.small, { color: look.textColor }]}>
            {look.icon}
          </Text>
        ) : null}
        <Text importantForAccessibility="no" numberOfLines={1} ellipsizeMode="clip" style={[type.bar, styles.barName, { color: look.textColor }]}>
          {text.name}
        </Text>
      </View>
      {text.detail ? (
        <Text importantForAccessibility="no" numberOfLines={1} ellipsizeMode="clip" style={[type.caption, { color: look.textColor }]}>
          {text.detail}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** "10 oda boş", or "Boş oda yok". */
export function freeText(count: number, t: TFunction): string {
  return count === 0 ? t('occupancy.noFreeRooms') : t('occupancy.freeRooms', { count });
}

/** Kinds that a window may not have are listed only when it can show them: a finished stay is always before today. */
export function legendKinds(stays: OccupancyStay[], from: string, today: string, now: Date): StayKind[] {
  return [
    'confirmed',
    'checkedIn',
    'option',
    ...(stays.some((s) => stayKind(s, today, now) === 'optionExpired') ? (['optionExpired'] as const) : []),
    'overdue',
    ...(from < today ? (['checkedOut'] as const) : []),
  ];
}

function occupiedColumns(bars: Bar[]): Set<number> {
  const cols = new Set<number>();
  for (const b of bars) for (let i = 0; i < b.span; i++) cols.add(b.startCol + i);
  return cols;
}

const BAR_INSET = 1.5;
const BAR_GAP = 3;
const ICON_WIDTH = 12;
const DAY_CIRCLE = 32;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  stale: { opacity: 0.5 },
  // Room for the last rows and the legend above the floating "+".
  content: { paddingBottom: space.xxl * 3 },
  row: { flexDirection: 'row' },
  head: { borderBottomWidth: 1 },
  bottomLine: { borderBottomWidth: 1 },
  nameCell: { paddingLeft: space.sm, paddingRight: space.xs, justifyContent: 'center', borderBottomWidth: 1 },
  headCell: { alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1 },
  dayNumber: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  cell: { borderLeftWidth: 1, borderBottomWidth: 1 },
  groupTitle: { justifyContent: 'center', paddingLeft: space.sm, borderBottomWidth: 1 },
  bar: {
    position: 'absolute',
    top: BAR_GAP,
    bottom: BAR_GAP,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    overflow: 'hidden',
  },
  barLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  barName: { flexShrink: 1 },
});
