import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { label: string; selected: boolean; onPress: () => void; disabled?: boolean; /** Shares the whole row equally with the other filling chips. */ fill?: boolean };

/** One option of a pick-one group (radio): filled with the primary colour when picked. */
export function ChoiceChip({ label, selected, onPress, disabled = false, fill = false }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { backgroundColor: colors.surface, borderColor: colors.border },
        fill && styles.fill,
        disabled && styles.inactive,
      ]}>
      <Text style={[type.bodyStrong, { color: selected ? colors.onPrimary : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/** The pick-one group around ChoiceChips: a radiogroup that wraps its chips 8 dp apart. */
export function ChoiceChipGroup({ children, accessibilityLabel }: { children: ReactNode; accessibilityLabel?: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.group}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: hit.min,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
  fill: { flex: 1, alignItems: 'center' },
  inactive: { opacity: 0.45 },
});
