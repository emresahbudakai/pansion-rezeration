import { Pressable, StyleSheet, Text } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

export type Action = { icon: IconName; title: string; accessibilityLabel: string; onPress: () => void; disabled?: boolean };

/** The actions of an opened box or row, side by side: an icon over its name. The parent lays them in a row. */
export function ActionButtons({ actions }: { actions: Action[] }) {
  const { colors } = useTheme();
  return actions.map((a, i) => (
    <Pressable
      key={a.title}
      accessibilityRole="button"
      accessibilityLabel={a.accessibilityLabel}
      accessibilityState={{ disabled: a.disabled ?? false }}
      disabled={a.disabled}
      onPress={a.onPress}
      style={({ pressed }) => [
        styles.action,
        i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.border },
        pressed && { backgroundColor: colors.surfaceAlt },
        a.disabled && styles.inactive,
      ]}>
      <Icon name={a.icon} color={colors.primary} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={[type.bar, { color: colors.primary }]}>
        {a.title}
      </Text>
    </Pressable>
  ));
}

const styles = StyleSheet.create({
  action: { flex: 1, minHeight: hit.min + space.sm, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.xs / 2 },
  inactive: { opacity: 0.45 },
});
