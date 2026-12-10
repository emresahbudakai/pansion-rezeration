import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { BEDS_MAX } from '@/stays/limits';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Card } from '@/ui/Card';
import { Stepper } from '@/ui/Stepper';
import { TileGrid, tileStyle } from '@/ui/Tile';

type Props = {
  names: string[];
  /** Bed count of each name. */
  beds: Record<string, number>;
  onBedsChange: (name: string, beds: number) => void;
};

/** Rooms as tiles, three to a row; a short last row is centred. Each tile has its label and a bed count stepper. */
export function RoomTiles({ names, beds, onBedsChange }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <TileGrid>
      {names.map((name) => (
        <Card key={name} testID={`room-tile-${name}`} style={tileStyle}>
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
    </TileGrid>
  );
}

const styles = StyleSheet.create({
  name: { textAlign: 'center' },
});
