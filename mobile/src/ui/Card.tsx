import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { elevation, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; testID?: string };

/**
 * Surface block: shadow in light, 1 px border in dark (shadows do not show on a dark background).
 * `selected` (a picked card, e.g. a room in the search) adds a 2 px primary frame.
 */
export function useCardStyle({ selected = false }: { selected?: boolean } = {}): ViewStyle {
  const { colors, scheme } = useTheme();
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    ...(scheme === 'dark' ? { borderWidth: 1, borderColor: colors.border } : elevation(colors)),
    ...(selected ? { borderWidth: 2, borderColor: colors.primary } : null),
  };
}

export function Card({ children, onPress, style, testID = 'card' }: Props) {
  const card = useCardStyle();
  if (onPress) {
    return (
      <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={[card, styles.padding, style]}>
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[card, styles.padding, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  padding: { paddingVertical: space.md, paddingHorizontal: space.lg },
});
