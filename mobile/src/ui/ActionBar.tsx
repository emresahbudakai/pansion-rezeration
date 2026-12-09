import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** At most one short line (an error, or what is still missing) above the buttons; longer notices go in the content. */
  message?: string | null;
  children: ReactNode;
};

/** A form's / detail's buttons, placed as the last child of the screen content (never pinned). Children stretch full width. */
export function ActionBar({ message, children }: Props) {
  const { colors } = useTheme();
  return (
    <View testID="action-bar" style={styles.bar}>
      {message ? (
        <Text accessibilityRole="alert" numberOfLines={2} style={[type.caption, { color: colors.danger }]}>
          {message}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: space.sm, alignItems: 'stretch' },
});
