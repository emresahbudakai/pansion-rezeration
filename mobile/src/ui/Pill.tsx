import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { title: string; onPress: () => void };

/** A light header action (e.g. Bugün): soft primary pill, 48 dp tall to touch. */
export function Pill({ title, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.touch}>
      <View testID="pill" style={[styles.pill, { backgroundColor: colors.primarySoft }]}>
        <Text style={[type.bodyStrong, { color: colors.onPrimarySoft }]}>{title}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { minWidth: hit.min, minHeight: hit.min, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs },
});
