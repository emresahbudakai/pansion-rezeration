import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Bottom area for a form's / detail's buttons; the screen places it after its ScrollView. Children stretch full width. */
export function ActionBar({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      testID="action-bar"
      edges={['bottom']}
      style={[styles.bar, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
    gap: space.sm,
    alignItems: 'stretch',
  },
});
