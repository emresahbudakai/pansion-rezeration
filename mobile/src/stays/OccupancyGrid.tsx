import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { shortName } from './conflicts';
import { daysFrom, formatDay, formatRange } from './dates';
import { layoutBars, type Bar, type OccupancyStay } from './layoutBars';
import { kindStyle, stayKind } from './visual';
import { roomLabel } from './roomLabel';

export type GridRoom = { id: string; name: string };
export type GridGroup = { id: string; name: string; isDefault: boolean; rooms: GridRoom[] };

type Props = {
  groups: GridGroup[];
  stays: OccupancyStay[];
  from: string;
  days: number;
  today: string;
  canEdit: boolean;
  /** The shown stays belong to another week (a new week is loading): dim the grid and ignore taps. */
  stale?: boolean;
  onBarPress: (stayId: string) => void;
  onEmptyCellPress: (roomId: string, day: string) => void;
};

const ROW_MIN_HEIGHT = 48;

/**
 * Rooms down, days across. A plain ScrollView (not a virtualised list): a pension has tens of rooms, and a
 * ScrollView keeps the layout simple. The room column grows with the font size; bar text is one
 * line with an ellipsis.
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
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const columns = useMemo(() => daysFrom(from, days), [from, days]);
  const bars = useMemo(() => layoutBars(stays, from, days), [stays, from, days]);
  const now = new Date();
  // Rows grow with the user's font size so one line of bar text always fits.
  const rowHeight = ROW_MIN_HEIGHT * Math.max(1, PixelRatio.getFontScale());

  return (
    <ScrollView contentContainerStyle={styles.content} style={stale ? styles.stale : undefined}>
      <View style={styles.row}>
        <View style={styles.nameCol} />
        <View style={styles.cells}>
          {columns.map((day) => (
            <View
              key={day}
              accessible
              accessibilityLabel={day === today ? `${formatDay(day)}, ${t('occupancy.today')}` : formatDay(day)}
              style={[styles.headCell, day === today && { backgroundColor: colors.border }]}>
              <Text numberOfLines={2} style={[styles.headText, { color: colors.textMuted }]}>
                {formatDay(day)}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {groups.map((group) => (
        <View key={group.id}>
          {group.isDefault ? null : (
            <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.text }]}>
              {group.name}
            </Text>
          )}
          {group.rooms.map((room) => {
            const roomBars = bars.get(room.id) ?? [];
            const taken = occupiedColumns(roomBars);
            return (
              <View
                key={room.id}
                style={[styles.row, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <View style={styles.nameCol}>
                  <Text style={[styles.roomName, { color: colors.text }]}>{roomLabel(room.name)}</Text>
                </View>
                <View style={[styles.cells, { minHeight: rowHeight }]}>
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
                          { borderLeftColor: colors.border },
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
                      days={days}
                      today={today}
                      now={now}
                      disabled={stale}
                      onPress={onBarPress}
                    />
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

function StayBar({
  bar,
  roomName,
  days,
  today,
  now,
  disabled,
  onPress,
}: {
  bar: Bar;
  roomName: string;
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
          left: `${(bar.startCol / days) * 100}%`,
          width: `${(bar.span / days) * 100}%`,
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
  stale: { opacity: 0.5 },
  stripes: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  stripe: { width: 2, marginRight: 6, opacity: 0.2 },
  content: { paddingBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  nameCol: { minWidth: 44, maxWidth: '30%', flexShrink: 0, paddingHorizontal: 4, justifyContent: 'center' },
  roomName: { fontSize: 14, fontWeight: '600' },
  cells: { flex: 1, flexDirection: 'row', position: 'relative' },
  headCell: { flex: 1, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  headText: { fontSize: 11, textAlign: 'center' },
  cell: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth },
  groupTitle: { fontSize: 15, fontWeight: '700', paddingHorizontal: 4, paddingTop: 12, paddingBottom: 4 },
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
