import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { bedsLabel, roomLabel } from '@/stays/roomLabel';
import { Stepper } from '@/ui/Stepper';

import { MAX_BEDS } from './setupMachine';

type Props = {
  names: string[];
  /** Bed count of each name. */
  beds: Record<string, number>;
  onBedsChange: (name: string, beds: number) => void;
};

/** One card per room with its label and a bed count stepper. */
export function RoomTiles({ names, beds, onBedsChange }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {names.map((name) => (
        <View key={name} style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.name, { color: colors.text }]}>{roomLabel(name)}</Text>
          <Stepper
            value={beds[name]}
            min={1}
            max={MAX_BEDS}
            onChange={(n) => onBedsChange(name, n)}
            label={t('setup.bedsFor', { room: roomLabel(name) })}
            format={bedsLabel}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  name: { fontSize: 16, fontWeight: '600' },
});
