import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useCardStyle } from './Card';

type Props = {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
  /** Avatar slot. */
  left?: ReactNode;
};

/** One card per row (rows are spaced apart, not hairline-separated). */
export function ListRow({ title, subtitle, onPress, right, left }: Props) {
  const { colors } = useTheme();
  const card = useCardStyle();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={[card, styles.row]}>
      {left}
      <View style={styles.texts}>
        <Text style={[type.bodyStrong, { color: colors.text }]}>{title}</Text>
        {subtitle ? <Text style={[type.caption, { color: colors.textMuted }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: hit.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginBottom: space.sm,
  },
  texts: { flex: 1 },
});
