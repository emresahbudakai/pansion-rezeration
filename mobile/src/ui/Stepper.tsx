import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

type Props = {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
  format?: (n: number) => string;
  /** Narrow layout for tiles: the value on top, the two buttons side by side under it. */
  compact?: boolean;
};

export function Stepper({ value, min, max, onChange, label, format = String, compact = false }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const canDecrement = value > min;
  const canIncrement = value < max;
  const valueText = <Text style={[styles.value, { color: colors.text }]}>{format(value)}</Text>;

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: format(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment' && canIncrement) onChange(value + 1);
        if (event.nativeEvent.actionName === 'decrement' && canDecrement) onChange(Math.min(value - 1, max));
      }}
      style={compact ? styles.column : styles.row}>
      {compact ? valueText : null}
      <View style={compact ? styles.compactButtons : styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('inputs.less')}
          accessibilityState={{ disabled: !canDecrement }}
          disabled={!canDecrement}
          onPress={() => onChange(Math.min(value - 1, max))}
          style={[styles.button, { borderColor: colors.border, backgroundColor: colors.surface }, !canDecrement && styles.inactive]}>
          <Text style={[styles.symbol, { color: colors.primary }]}>{t('inputs.minusSign')}</Text>
        </Pressable>
        {compact ? null : valueText}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('inputs.more')}
          accessibilityState={{ disabled: !canIncrement }}
          disabled={!canIncrement}
          onPress={() => onChange(value + 1)}
          style={[styles.button, { borderColor: colors.border, backgroundColor: colors.surface }, !canIncrement && styles.inactive]}>
          <Text style={[styles.symbol, { color: colors.primary }]}>{t('inputs.plusSign')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  column: { alignItems: 'center', gap: 4 },
  compactButtons: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  button: {
    minWidth: 44,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactive: { opacity: 0.4 },
  symbol: { fontSize: 22 },
  value: { fontSize: 16, minWidth: 56, textAlign: 'center' },
});
