import { Pressable, StyleSheet, View } from 'react-native';

import { hit, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

type Props = { icon: IconName; accessibilityLabel: string; onPress: () => void; disabled?: boolean };

// A 48 dp touch area with a 36 dp square drawn inside (Android ignores hitSlop past the parent's bounds).
const SQUARE = 36;

/** The one small icon button (period arrows, stepper − / +). */
export function IconButton({ icon, accessibilityLabel, onPress, disabled = false }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.touch, disabled && styles.inactive]}>
      <View testID="icon-button-square" style={[styles.square, { backgroundColor: colors.surfaceAlt }]}>
        <Icon name={icon} size={20} color={colors.text} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { width: hit.min, height: hit.min, alignItems: 'center', justifyContent: 'center' },
  square: { width: SQUARE, height: SQUARE, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  inactive: { opacity: 0.45 },
});
