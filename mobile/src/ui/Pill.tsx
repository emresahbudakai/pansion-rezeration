import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { title: string; onPress: () => void };

/** A light header action (e.g. Bugün): outlined like the secondary Button but lower; the touch area is 44 dp. */
export function Pill({ title, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.touch}>
      <View testID="pill" style={[styles.pill, { borderColor: colors.primary }]}>
        <Text style={[type.bodyStrong, { color: colors.primary }]}>{title}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { minWidth: hit.min, minHeight: hit.min, alignItems: 'center', justifyContent: 'center' },
  pill: { borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm },
});
