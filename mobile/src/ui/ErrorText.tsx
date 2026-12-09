import { Text } from 'react-native';

import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export function ErrorText({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>
      {message}
    </Text>
  );
}
