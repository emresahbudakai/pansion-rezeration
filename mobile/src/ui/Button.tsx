import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  /** For icon-like titles ('‹'); defaults to the title. */
  accessibilityLabel?: string;
};

export function Button({ title, onPress, variant = 'primary', loading = false, disabled = false, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const filled = variant !== 'secondary';
  const background = variant === 'danger' ? colors.danger : colors.primary;
  const textColor = variant === 'danger' ? colors.onDanger : filled ? colors.onPrimary : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.base,
        filled ? { backgroundColor: background } : { borderColor: colors.primary, borderWidth: 1 },
        inactive && styles.inactive,
      ]}>
      <Text style={[styles.title, { color: textColor }, loading && styles.hidden]}>{title}</Text>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator testID="button-spinner" color={textColor} />
        </View>
      ) : null}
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
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
