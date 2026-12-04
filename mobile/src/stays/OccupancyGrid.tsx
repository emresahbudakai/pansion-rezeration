import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { shortName } from './conflicts';
import { daysFrom, formatDay, formatRange } from './dates';
import { layoutBars, type Bar, type OccupancyStay } from './layoutBars';
import { kindStyle, stayKind } from './visual';

export type GridRoom = { id: string; name: string };
export type GridGroup = { id: string; name: string; isDefault: boolean; rooms: GridRoom[] };

type Props = {
  groups: GridGroup[];
  stays: OccupancyStay[];
  from: string;
  days: number;
  today: string;
  canEdit: boolean;
  onBarPress: (stayId: string) => void;
  onEmptyCellPress: (roomId: string, day: string) => void;
};

const ROW_MIN_HEIGHT = 48;

/**
 * Rooms down, days across. A plain ScrollView (not a virtualised list): a pension has tens of rooms, and a
 * ScrollView keeps the sticky-free layout simple. The room column grows with the font size; bar text is one
 * line with an ellipsis.
 */
export function OccupancyGrid({ groups, stays, from, days, today, canEdit, onBarPress, onEmptyCellPress }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const columns = useMemo(() => daysFrom(from, days), [from, days]);
  const bars = useMemo(() => layoutBars(stays, from, days), [stays, from, days]);
  const now = new Date();
  // Rows grow with the user's font size so one line of bar text always fits.
  const rowHeight = ROW_MIN_HEIGHT * Math.max(1, PixelRatio.getFontScale());

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <View style={styles.nameCol} />
        <View style={styles.cells}>
          {columns.map((day) => (
            <View
              key={day}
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
          {group.rooms.map((room) => (
            <View key={room.id} style={[styles.row, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <View style={styles.nameCol}>
                <Text style={[styles.roomName, { color: colors.text }]}>{room.name}</Text>
              </View>
              <View style={[styles.cells, { minHeight: rowHeight }]}>
                {columns.map((day) => (
                  <Pressable
                    key={day}
                    disabled={!canEdit}
                    accessibilityRole={canEdit ? 'button' : undefined}
                    accessibilityLabel={t('stays.emptyCellLabel', { room: room.name, date: formatDay(day) })}
                    onPress={() => onEmptyCellPress(room.id, day)}
                    style={[
                      styles.cell,
                      { borderLeftColor: colors.border },
                      day === today && { backgroundColor: colors.border },
                    ]}
                  />
                ))}
                {(bars.get(room.id) ?? []).map((bar) => (
                  <StayBar
                    key={bar.stayId}
                    bar={bar}
                    roomName={room.name}
                    days={days}
                    today={today}
                    now={now}
                    onPress={onBarPress}
                  />
                ))}
              </View>
            </View>
          ))}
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
  onPress,
}: {
  bar: Bar;
  roomName: string;
  days: number;
  today: string;
  now: Date;
  onPress: (stayId: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { stay } = bar;
  const kind = stayKind(stay, today, now);
  const style = kindStyle(kind, colors);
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
      onPress={() => onPress(stay.stayId)}
      style={[
        styles.bar,
        {
          left: `${(bar.startCol / days) * 100}%`,
          width: `${(bar.span / days) * 100}%`,
          borderColor: style.color,
          backgroundColor: colors.surface,
          // Options read as "dashed"; a checked-out stay is faded.
          borderStyle: style.dashed || style.striped ? 'dashed' : 'solid',
          borderTopLeftRadius: bar.continuesBefore ? 0 : 8,
          borderBottomLeftRadius: bar.continuesBefore ? 0 : 8,
          borderTopRightRadius: bar.continuesAfter ? 0 : 8,
          borderBottomRightRadius: bar.continuesAfter ? 0 : 8,
        },
      ]}>
      <Text importantForAccessibility="no" numberOfLines={1} ellipsizeMode="tail" style={[styles.barText, { color: style.color }]}>
        {style.icon ? `${style.icon} ` : ''}
        {shortName(stay.guestName)}
        {stay.paymentReceived ? '' : ` ${colors.status.unpaid.icon ?? '₺'}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
