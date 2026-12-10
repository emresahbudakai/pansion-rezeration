import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { elevation, hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

type Props = {
  title: string;
  onPress: () => void;
  /**
   * primary: the one filled action; secondary: outlined; danger: outlined red button for destructive acts (cancel a
   * booking, delete, archive); quiet: outlined in grey, it only dismisses a form, sheet or dialog ("Vazgeç").
   */
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  loading?: boolean;
  disabled?: boolean;
  /** For icon-like titles ('‹'); defaults to the title. */
  accessibilityLabel?: string;
  icon?: IconName;
  fullWidth?: boolean;
  /** For the action row of a list card: 36 dp tall; its container must leave 4 dp above and below for the touch area. */
  compact?: boolean;
};

const COMPACT_HEIGHT = 36;
const COMPACT_SLOP = { top: (hit.min - COMPACT_HEIGHT) / 2, bottom: (hit.min - COMPACT_HEIGHT) / 2 };

export function Button({ title, onPress, variant = 'primary', loading = false, disabled = false, accessibilityLabel, icon, fullWidth = false, compact = false }: Props) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const textColor =
    variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.danger : variant === 'quiet' ? colors.textMuted : colors.primary;
  const look =
    variant === 'primary'
      ? { backgroundColor: colors.primary, ...(inactive ? null : elevation(colors)) }
      : variant === 'quiet'
        ? { borderColor: colors.textMuted, borderWidth: 1.5 }
        : variant === 'secondary'
          ? { borderColor: colors.primary, borderWidth: 1.5 }
        : variant === 'danger'
          ? { borderColor: colors.danger, borderWidth: 1.5 }
          : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={compact ? COMPACT_SLOP : undefined}
      onPress={onPress}
      style={[styles.base, compact && styles.compact, look, fullWidth && styles.fullWidth, inactive && styles.inactive]}>
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? <Icon name={icon} color={textColor} /> : null}
        <Text style={[styles.title, compact && styles.compactTitle, { color: textColor }]}>{title}</Text>
      </View>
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
    minHeight: hit.min,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: COMPACT_HEIGHT, paddingHorizontal: space.sm, paddingVertical: space.xs },
  compactTitle: { fontSize: 13 },
  fullWidth: { alignSelf: 'stretch' },
  inactive: { opacity: 0.45 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  title: { ...type.bodyStrong, textAlign: 'center', flexShrink: 1 },
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
