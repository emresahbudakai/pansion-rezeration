import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { elevation, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> };

/** Surface block: shadow in light, 1 px border in dark (shadows do not show on a dark background). */
export function useCardStyle(): ViewStyle {
  const { colors, scheme } = useTheme();
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    ...(scheme === 'dark' ? { borderWidth: 1, borderColor: colors.border } : elevation(colors)),
  };
}

export function Card({ children, onPress, style }: Props) {
  const card = useCardStyle();
  if (onPress) {
    return (
      <Pressable testID="card" accessibilityRole="button" onPress={onPress} style={[card, styles.padding, style]}>
        {children}
      </Pressable>
    );
  }
  return (
    <View testID="card" style={[card, styles.padding, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  padding: { paddingVertical: space.md, paddingHorizontal: space.lg },
});
