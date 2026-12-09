import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { hit, radius, space, type } from '@/theme/tokens';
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

// Each button is a 48 dp touch area with a 36 dp square drawn inside (Android ignores hitSlop past the parent's bounds).
const BUTTON = 36;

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
          style={[styles.touch, !canDecrement && styles.inactive]}>
          <View style={[styles.square, { backgroundColor: colors.surfaceAlt }]}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.symbol, { color: colors.text }]}>{t('inputs.minusSign')}</Text>
          </View>
        </Pressable>
        {compact ? null : valueText}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('inputs.more')}
          accessibilityState={{ disabled: !canIncrement }}
          disabled={!canIncrement}
          onPress={() => onChange(value + 1)}
          style={[styles.touch, !canIncrement && styles.inactive]}>
          <View style={[styles.square, { backgroundColor: colors.surfaceAlt }]}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.symbol, { color: colors.text }]}>{t('inputs.plusSign')}</Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  column: { alignItems: 'center', gap: space.xs },
  compactButtons: { flexDirection: 'row', alignItems: 'center' },
  touch: { width: hit.min, height: hit.min, alignItems: 'center', justifyContent: 'center' },
  square: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactive: { opacity: 0.45 },
  symbol: type.heading,
  value: { ...type.bodyStrong, minWidth: space.xxl, textAlign: 'center' },
});
