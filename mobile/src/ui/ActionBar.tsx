import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** At most one short line (an error, or what is still missing) above the buttons; longer notices go in the content. */
  message?: string | null;
  children: ReactNode;
};

/** Bottom area for a form's / detail's buttons; the screen places it after its ScrollView. Children stretch full width. */
export function ActionBar({ message, children }: Props) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      testID="action-bar"
      edges={['bottom']}
      style={[styles.bar, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
      {message ? (
        <Text accessibilityRole="alert" numberOfLines={2} style={[type.caption, { color: colors.danger }]}>
          {message}
        </Text>
      ) : null}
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
