import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
};

export function Button({ title, onPress, variant = 'primary', loading = false, disabled = false }: Props) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const filled = variant !== 'secondary';
  const background = variant === 'danger' ? colors.danger : colors.primary;
  const textColor = filled ? '#FFFFFF' : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.base,
        filled ? { backgroundColor: background } : { borderColor: colors.primary, borderWidth: 1 },
        inactive && styles.inactive,
      ]}>
      {loading ? (
        <ActivityIndicator testID="button-spinner" color={textColor} />
      ) : (
        <Text style={[styles.title, { color: textColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactive: { opacity: 0.5 },
  title: { fontSize: 16, fontWeight: '600' },
});
