import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { label: string; onPress?: () => void };

/**
 * A small soft-primary label (e.g. "3 kez geldi" inside the name field). With `onPress` it is a small tappable chip
 * (e.g. a search-history entry); the touch area is at least hit.min tall, the pill centred in it.
 */
export function Tag({ label, onPress }: Props) {
  const { colors } = useTheme();
  const body = (
    <View testID="tag" style={[styles.tag, { backgroundColor: colors.primarySoft }]}>
      <Text style={[type.small, { color: colors.onPrimarySoft }]}>{label}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.touch}>
      {body}
    </Pressable>
  );
}

/** Tags side by side, wrapping onto the next line. */
export function TagGroup({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

const styles = StyleSheet.create({
  tag: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.xs, flexShrink: 1 },
  touch: { minHeight: hit.min, justifyContent: 'center', flexShrink: 1 },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
