import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';

export function ErrorText({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="alert" style={[styles.text, { color: colors.danger }]}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 14 },
});
