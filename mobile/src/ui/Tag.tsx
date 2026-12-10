import { StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** A small soft-primary label (e.g. "3 kez geldi" inside the name field). */
export function Tag({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View testID="tag" style={[styles.tag, { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }]}>
      <Text style={[type.small, { color: colors.onPrimarySoft }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.xs, flexShrink: 1 },
});
