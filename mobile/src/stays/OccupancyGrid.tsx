import { useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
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
import { FILL } from '@/ui/StatusBadge';

import { barText } from './barText';
import { daysFrom, formatDay, formatDayNumber, formatRange, formatWeekday } from './dates';
import { gridRows, gridSizes, rowHeight, type GridGroup, type GridRoom, type GridRow, type GridSizes } from './gridLayout';
import { GridLegend } from './GridLegend';
import { layoutBars, type Bar, type OccupancyStay } from './layoutBars';
import { kindStyle, stayKind } from './visual';
import { roomLabel } from './roomLabel';

export type { GridGroup, GridRoom };

export type OccupancyGridHandle = {
  /** Scrolls the days back to the first column (the window's start). */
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
  const sizes = useMemo(() => gridSizes(gridWidth, fontScale), [gridWidth, fontScale]);
  const columns = useMemo(() => daysFrom(from, days), [from, days]);
  const bars = useMemo(() => layoutBars(stays, from, days), [stays, from, days]);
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
  const band = colors.surfaceAlt;
  const rowBorder = { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth };

  return (
    <View style={[styles.fill, stale && styles.stale]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.row}>
        <View testID="grid-corner" style={{ width: sizes.roomColWidth, height: sizes.headerHeight }} />
        <ScrollView ref={headerRef} horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false}>
          <View style={[styles.row, { width: bodyWidth }]}>
            {columns.map((day) => {
              const isToday = day === today;
              return (
                <View
                  key={day}
                  accessible
                  accessibilityLabel={isToday ? `${formatDay(day)}, ${t('occupancy.today')}` : formatDay(day)}
                  style={[
                    styles.headCell,
                    { width: sizes.dayWidth, height: sizes.headerHeight },
                    isToday && { backgroundColor: colors.primary },
                  ]}>
                  <Text numberOfLines={1} style={[type.small, { color: isToday ? colors.onPrimary : colors.textMuted }]}>
                    {isToday ? t('occupancy.today').toLocaleUpperCase('tr-TR') : formatWeekday(day)}
                  </Text>
                  <Text numberOfLines={1} style={[type.bodyStrong, { color: isToday ? colors.onPrimary : colors.text }]}>
                    {formatDayNumber(day)}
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
                  style={[styles.groupBand, { height: heightOf(row), backgroundColor: band }]}>
                  {/* The title spans the column and the days (it overflows the narrow column), so the full kat name
                      shows and stays put while the days scroll sideways under it. Long names wrap. */}
                  <Text
                    accessibilityRole="header"
                    onLayout={(e) => onTitleLayout(row.key, e.nativeEvent.layout.height)}
                    style={[type.label, { width: gridWidth - space.sm * 2, color: colors.text }]}>
                    {row.group.name}
                  </Text>
                </View>
              ) : (
                <View
                  key={row.key}
                  testID={`grid-col-${row.key}`}
                  style={[styles.nameCell, rowBorder, { height: heightOf(row) }]}>
                  <Text numberOfLines={1} style={[type.bodyStrong, { color: colors.text }]}>
                    {roomLabel(row.room.name)}
                  </Text>
                </View>
              ),
            )}
          </View>
          <ScrollView ref={bodyRef} testID="grid-hscroll" horizontal onScroll={onBodyScroll} scrollEventThrottle={16}>
            <View style={{ width: bodyWidth }}>
              {rows.map((row) =>
                row.kind === 'group' ? (
                  // The kat band continues across the days: same height and colour as in the room column.
                  <View
                    key={row.key}
                    testID={`grid-body-${row.key}`}
                    style={{ height: heightOf(row), backgroundColor: band }}
                  />
                ) : (
                  <RoomRow
                    key={row.key}
                    testID={`grid-body-${row.key}`}
                    room={row.room}
                    roomBars={bars.get(row.room.id) ?? []}
                    columns={columns}
                    sizes={sizes}
                    rowStyle={rowBorder}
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
        <GridLegend />
      </ScrollView>
    </View>
  );
}

function RoomRow({
  testID,
  room,
  roomBars,
  columns,
  sizes,
  rowStyle,
  today,
  now,
  canEdit,
  stale,
  onBarPress,
  onEmptyCellPress,
}: {
  testID: string;
  room: GridRoom;
  roomBars: Bar[];
  columns: string[];
  sizes: GridSizes;
  rowStyle: { borderTopColor: string; borderTopWidth: number };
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
  return (
    <View testID={testID} style={[styles.row, rowStyle, { height: sizes.rowHeight }]}>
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
              { width: sizes.dayWidth, borderLeftColor: colors.border },
              day === today && { backgroundColor: colors.primarySoft },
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
  today,
  now,
  disabled,
  onPress,
}: {
  bar: Bar;
  roomName: string;
  dayWidth: number;
  today: string;
  now: Date;
  disabled: boolean;
  onPress: (stayId: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { stay } = bar;
  const kind = stayKind(stay, today, now);
  const style = kindStyle(kind, colors);
  const { fill, onFill } = colors.status[FILL[kind]];
  // Checked-out (and cancelled) stays are only an outline: transparent, dashed edge, muted text.
  const faded = kind === 'checkedOut' || kind === 'cancelled';
  const textColor = faded ? colors.textMuted : onFill;
  const unpaid = colors.status.unpaid;
  // A one-night bar at a large font has room for the initials only: no status icon, the ₺ tag in the corner.
  const fontScale = PixelRatio.getFontScale();
  const narrow = bar.span === 1 && fontScale > 1.2;
  const label = t('stays.barLabel', {
    room: roomName,
    guest: stay.guestName,
    range: formatRange(stay.checkIn, stay.checkOut),
    status: t(`stays.kind.${kind}`),
  });
  // A small gap between back-to-back stays; none where the bar runs on past the window's edge.
  const insetLeft = bar.continuesBefore ? 0 : BAR_INSET;
  const insetRight = bar.continuesAfter ? 0 : BAR_INSET;
  const width = bar.span * dayWidth - insetLeft - insetRight;
  const hasIcon = !!style.icon && !narrow;
  const hasTag = !stay.paymentReceived && !!unpaid.icon;
  // What the side padding, the status icon and the ₺ tag leave for the name.
  const textWidth = width - space.xs * 2 - (hasIcon ? ICON_WIDTH * fontScale + space.xs : 0) - (hasTag ? TAG_WIDTH * fontScale + space.xs : 0);
  const before = bar.continuesBefore ? 0 : radius.md;
  const after = bar.continuesAfter ? 0 : radius.md;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => onPress(stay.stayId)}
      style={[
        styles.bar,
        {
          left: bar.startCol * dayWidth + insetLeft,
          width,
          backgroundColor: faded ? 'transparent' : fill,
          borderTopLeftRadius: before,
          borderBottomLeftRadius: before,
          borderTopRightRadius: after,
          borderBottomRightRadius: after,
        },
        (faded || style.striped) && {
          borderWidth: BAR_BORDER,
          borderColor: style.color,
          borderStyle: faded ? 'dashed' : 'solid',
        },
      ]}>
      {style.striped ? <Stripes color={onFill} /> : null}
      {hasIcon ? (
        <Text importantForAccessibility="no" style={[type.small, { color: textColor }]}>
          {style.icon}
        </Text>
      ) : null}
      <Text importantForAccessibility="no" numberOfLines={1} ellipsizeMode="clip" style={[type.small, styles.barName, { color: textColor }]}>
        {barText(stay.guestName, textWidth, fontScale)}
      </Text>
      {hasTag ? (
        <View testID="unpaid-tag" importantForAccessibility="no" style={[narrow ? styles.cornerTag : styles.tag, { backgroundColor: unpaid.fill }]}>
          <Text style={[type.small, { color: unpaid.onFill }]}>{unpaid.icon}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function occupiedColumns(bars: Bar[]): Set<number> {
  const cols = new Set<number>();
  for (const b of bars) for (let i = 0; i < b.span; i++) cols.add(b.startCol + i);
  return cols;
}

const STRIPE_COUNT = 60;
const STRIPE_STEP = 8;
const BAR_INSET = 2;
const BAR_BORDER = 1.5;
const ICON_WIDTH = 12;
const TAG_WIDTH = 16;

/** Thin vertical stripes behind the text (spec 5.3 "çizgili desen"); clipped by the bar's overflow. */
function Stripes({ color }: { color: string }) {
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.stripes}>
      {Array.from({ length: STRIPE_COUNT }, (_, i) => (
        <View key={i} style={[styles.stripe, { left: i * STRIPE_STEP, backgroundColor: color }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  stale: { opacity: 0.5 },
  stripes: StyleSheet.absoluteFill,
  stripe: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.2 },
  // Room for the last rows and the legend above the floating "+".
  content: { paddingBottom: space.xxl * 3 },
  row: { flexDirection: 'row' },
  nameCell: { paddingHorizontal: space.xs, justifyContent: 'center' },
  headCell: {
    paddingVertical: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
  },
  cell: { borderLeftWidth: StyleSheet.hairlineWidth },
  groupBand: { paddingHorizontal: space.sm, justifyContent: 'center' },
  bar: {
    position: 'absolute',
    top: space.xs,
    bottom: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
    overflow: 'hidden',
  },
  barName: { flexShrink: 1 },
  tag: { marginLeft: 'auto', paddingHorizontal: space.xs, borderRadius: radius.sm / 2 },
  cornerTag: { position: 'absolute', top: 0, right: 0, paddingHorizontal: space.xs, borderBottomLeftRadius: radius.sm },
});
