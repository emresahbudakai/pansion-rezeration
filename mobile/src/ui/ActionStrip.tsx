import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

export type Action = { icon: IconName; title: string; accessibilityLabel: string; onPress: () => void; disabled?: boolean };

/** The edge of the strip and of what it belongs to. */
export const STRIP_BORDER = 1.5;
const POINTER = 12;

/**
 * The actions of an opened box or row, in a framed strip under it: an icon over each name, and a pointer to what is
 * open. `pointAt`: where the middle of that is, 0-1 of the width.
 */
export function ActionStrip({ actions, pointAt }: { actions: Action[]; pointAt: number }) {
  const { colors } = useTheme();
  const edge = { backgroundColor: colors.surface, borderColor: colors.primary };
  return (
    <View testID="box-actions" style={[styles.strip, edge]}>
      <View style={[styles.pointer, edge, { left: `${pointAt * 100}%` }]} />
      {actions.map((a, i) => (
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
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', borderWidth: STRIP_BORDER, borderRadius: radius.md, padding: space.xs },
  // A square turned on its corner, half of it over the strip's top edge.
  pointer: {
    position: 'absolute',
    top: -(POINTER / 2 + STRIP_BORDER),
    width: POINTER,
    height: POINTER,
    marginLeft: -POINTER / 2,
    borderTopWidth: STRIP_BORDER,
    borderLeftWidth: STRIP_BORDER,
    transform: [{ rotate: '45deg' }],
  },
  action: { flex: 1, minHeight: hit.min + space.sm, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.xs / 2 },
  inactive: { opacity: 0.45 },
});
