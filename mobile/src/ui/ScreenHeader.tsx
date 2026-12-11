import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { title: string; overline?: string; right?: ReactNode };

/** Header of a tab root: optional overline (e.g. the date), big title, optional right slot. */
export function ScreenHeader({ title, overline, right }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        {overline ? <Text style={[type.label, { color: colors.textMuted }]}>{overline}</Text> : null}
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[type.title, { color: colors.text }]}>
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  texts: { flex: 1, gap: space.xs },
});
