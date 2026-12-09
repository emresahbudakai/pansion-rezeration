import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** A "label · value" line of a detail card, with a divider above; the value sits right-aligned. */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: colors.border }]}>
      <Text style={[type.body, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[type.body, styles.value, { color: colors.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.sm,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  value: { flexShrink: 1, textAlign: 'right' },
});
