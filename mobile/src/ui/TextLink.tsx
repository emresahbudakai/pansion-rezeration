import { Pressable, StyleSheet, Text } from 'react-native';

import { hit, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** A small in-form action shown as underlined primary text (e.g. "Tarih seç"); 48 dp tall to touch. */
export function TextLink({ title, onPress }: { title: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.touch}>
      <Text style={[type.bodyStrong, styles.text, { color: colors.primary }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { minHeight: hit.min, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { textDecorationLine: 'underline' },
});
