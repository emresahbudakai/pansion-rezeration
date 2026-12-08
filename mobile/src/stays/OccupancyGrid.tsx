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

import { useTheme } from '@/theme/useTheme';

import { shortName } from './conflicts';
import { daysFrom, formatDay, formatRange } from './dates';
import { gridRows, gridSizes, rowHeight, type GridGroup, type GridRoom, type GridSizes } from './gridLayout';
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
  const sizes = useMemo(() => gridSizes(width ?? window.width, fontScale), [width, window.width, fontScale]);
  const columns = useMemo(() => daysFrom(from, days), [from, days]);
  const bars = useMemo(() => layoutBars(stays, from, days), [stays, from, days]);
  const rows = useMemo(() => gridRows(groups), [groups]);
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
  const band = colors.border;
  const rowBorder = { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth };

  return (
    <View style={[styles.fill, stale && styles.stale]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.row}>
        <View testID="grid-corner" style={{ width: sizes.roomColWidth, height: sizes.headerHeight }} />
        <ScrollView ref={headerRef} horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false}>
          <View style={[styles.row, { width: bodyWidth }]}>
            {columns.map((day) => (
              <View
                key={day}
                accessible
                accessibilityLabel={day === today ? `${formatDay(day)}, ${t('occupancy.today')}` : formatDay(day)}
                style={[
                  styles.headCell,
                  { width: sizes.dayWidth, height: sizes.headerHeight },
                  day === today && { backgroundColor: colors.border },
                ]}>
                <Text numberOfLines={2} style={[styles.headText, { color: colors.textMuted }]}>
                  {formatDay(day)}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          <View testID="grid-col" style={{ width: sizes.roomColWidth }}>
            {rows.map((row) =>
              row.kind === 'group' ? (
                <View
                  key={row.key}
                  testID={`grid-col-${row.key}`}
                  style={[styles.groupBand, { height: rowHeight(row, sizes), backgroundColor: band }]}>
                  <Text accessibilityRole="header" numberOfLines={1} style={[styles.groupTitle, { color: colors.text }]}>
                    {row.group.name}
                  </Text>
                </View>
              ) : (
                <View
                  key={row.key}
                  testID={`grid-col-${row.key}`}
                  style={[styles.nameCell, rowBorder, { height: rowHeight(row, sizes) }]}>
                  <Text numberOfLines={1} style={[styles.roomName, { color: colors.text }]}>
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
                    style={{ height: rowHeight(row, sizes), backgroundColor: band }}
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
              day === today && { backgroundColor: colors.border },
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
  const faded = kind === 'checkedOut' || kind === 'cancelled';
  const label = t('stays.barLabel', {
    room: roomName,
    guest: stay.guestName,
    range: formatRange(stay.checkIn, stay.checkOut),
    status: t(`stays.kind.${kind}`),
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => onPress(stay.stayId)}
      style={[
        styles.bar,
        {
          left: bar.startCol * dayWidth,
          width: bar.span * dayWidth,
          // Checked-out stays are faded (border and fill only, so the text stays readable) with a dashed edge.
          borderColor: faded ? `${style.color}99` : style.color,
          backgroundColor: faded ? `${style.color}1A` : colors.surface,
          borderStyle: style.dashed ? 'dashed' : 'solid',
          borderTopLeftRadius: bar.continuesBefore ? 0 : 8,
          borderBottomLeftRadius: bar.continuesBefore ? 0 : 8,
          borderTopRightRadius: bar.continuesAfter ? 0 : 8,
          borderBottomRightRadius: bar.continuesAfter ? 0 : 8,
        },
      ]}>
      {style.striped ? <Stripes color={style.color} /> : null}
      <Text
        importantForAccessibility="no"
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[styles.barText, { color: faded ? colors.textMuted : style.color }]}>
        {style.icon ? `${style.icon} ` : ''}
        {shortName(stay.guestName)}
        {!stay.paymentReceived && colors.status.unpaid.icon ? (
          <Text style={{ color: colors.status.unpaid.color }}>{` ${colors.status.unpaid.icon}`}</Text>
        ) : null}
      </Text>
    </Pressable>
  );
}

function occupiedColumns(bars: Bar[]): Set<number> {
  const cols = new Set<number>();
  for (const b of bars) for (let i = 0; i < b.span; i++) cols.add(b.startCol + i);
  return cols;
}

const STRIPE_COUNT = 60;

/** Thin vertical stripes behind the text (spec 5.3 "çizgili desen"); clipped by the bar's overflow. */
function Stripes({ color }: { color: string }) {
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.stripes}>
      {Array.from({ length: STRIPE_COUNT }, (_, i) => (
        <View key={i} style={[styles.stripe, { backgroundColor: color }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  stale: { opacity: 0.5 },
  stripes: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  stripe: { width: 2, marginRight: 6, opacity: 0.2 },
  content: { paddingBottom: 24 },
  row: { flexDirection: 'row' },
  nameCell: { paddingHorizontal: 4, justifyContent: 'center' },
  roomName: { fontSize: 14, fontWeight: '600' },
  headCell: { paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  headText: { fontSize: 11, textAlign: 'center' },
  cell: { borderLeftWidth: StyleSheet.hairlineWidth },
  groupBand: { paddingHorizontal: 4, justifyContent: 'center' },
  groupTitle: { fontSize: 15, fontWeight: '700' },
  bar: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    borderWidth: 1.5,
    paddingHorizontal: 4,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  barText: { fontSize: 12, fontWeight: '600' },
});
