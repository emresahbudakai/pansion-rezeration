import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { IconButton } from './IconButton';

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
        <IconButton
          icon="remove"
          accessibilityLabel={t('inputs.less')}
          disabled={!canDecrement}
          onPress={() => onChange(Math.min(value - 1, max))}
        />
        {compact ? null : valueText}
        <IconButton icon="add" accessibilityLabel={t('inputs.more')} disabled={!canIncrement} onPress={() => onChange(value + 1)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  column: { alignItems: 'center', gap: space.xs },
  compactButtons: { flexDirection: 'row', alignItems: 'center' },
  value: { ...type.bodyStrong, minWidth: space.xxl, textAlign: 'center' },
});
