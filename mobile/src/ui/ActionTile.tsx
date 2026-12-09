import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useCardStyle } from './Card';
import { Icon, type IconName } from './Icon';

type Props = { icon: IconName; label: string; onPress: () => void };

/** One of the equal quick-action buttons above a detail (Ara · WhatsApp · Paylaş): icon over a short label. */
export function ActionTile({ icon, label, onPress }: Props) {
  const { colors } = useTheme();
  const card = useCardStyle();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[card, styles.tile]}>
      <Icon name={icon} color={colors.text} />
      <Text style={[type.small, styles.label, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/** Lays ActionTiles out side by side with equal widths. */
export function ActionTileRow({ children }: { children: ReactNode }) {
  return (
    <View testID="action-tiles" style={styles.row}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    minHeight: hit.min,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
  },
  label: { textAlign: 'center' },
});
