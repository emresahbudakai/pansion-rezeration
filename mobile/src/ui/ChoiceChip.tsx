import { Pressable, StyleSheet, Text } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { label: string; selected: boolean; onPress: () => void };

/** One option of a pick-one group (radio): filled with the primary colour when picked. */
export function ChoiceChip({ label, selected, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <Text style={[type.bodyStrong, { color: selected ? colors.onPrimary : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: hit.min,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
});
