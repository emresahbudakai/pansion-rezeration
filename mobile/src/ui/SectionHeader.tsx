import { Text } from 'react-native';

import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export function SectionHeader({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="header" style={[type.label, { color: colors.textMuted }]}>
      {title}
    </Text>
  );
}
