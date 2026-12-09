import { StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Conflict / option-held explanation, one line per fact. */
export function ConflictNotice({ lines }: { lines: string[] }) {
  const { colors } = useTheme();
  if (lines.length === 0) return null;
  return (
    <View accessibilityRole="alert" style={[styles.box, { borderColor: colors.status.attention.color, backgroundColor: colors.surface }]}>
      {lines.map((line) => (
        <Text key={line} style={[type.body, { color: colors.text }]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1.5, borderRadius: radius.md, padding: space.md, gap: space.xs },
});
