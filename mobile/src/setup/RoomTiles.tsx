import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { BEDS_MAX } from '@/stays/limits';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Card } from '@/ui/Card';
import { Stepper } from '@/ui/Stepper';

type Props = {
  names: string[];
  /** Bed count of each name. */
  beds: Record<string, number>;
  onBedsChange: (name: string, beds: number) => void;
};

export const TILES_PER_ROW = 3;

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

/** Rooms as tiles, three to a row; a short last row is centred. Each tile has its label and a bed count stepper. */
export function RoomTiles({ names, beds, onBedsChange }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {chunk(names, TILES_PER_ROW).map((row) => (
        <View
          key={row[0]}
          testID="room-tile-row"
          style={[styles.row, row.length < TILES_PER_ROW ? styles.shortRow : styles.fullRow]}>
          {row.map((name) => (
            <Card key={name} testID={`room-tile-${name}`} style={styles.tile}>
              <Text style={[type.subheading, styles.name, { color: colors.text }]} numberOfLines={2}>
                {roomLabel(name)}
              </Text>
              <Stepper
                compact
                value={beds[name]}
                min={1}
                max={BEDS_MAX}
                onChange={(n) => onBedsChange(name, n)}
                label={t('setup.bedsFor', { room: roomLabel(name) })}
                format={bedsLabel}
              />
            </Card>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  fullRow: { justifyContent: 'space-between' },
  shortRow: { justifyContent: 'center' },
  tile: {
    width: '32%',
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    alignItems: 'center',
    gap: space.sm,
  },
  name: { textAlign: 'center' },
});
