import { StyleSheet, Text, View } from 'react-native';

import type { Palette } from '@/theme/colors';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { initials } from './initials';

/** md: list rows; lg: the top of a person's screen. */
const SIZES = { md: 40, lg: 52 } as const;

type Props = { name: string; kind?: keyof Palette['status']; size?: keyof typeof SIZES };

/** Decorative initials circle; the row around it carries the name. */
export function Avatar({ name, kind, size: named = 'md' }: Props) {
  const size = SIZES[named];
  const { colors } = useTheme();
  const background = kind ? colors.status[kind].fill : colors.primarySoft;
  const foreground = kind ? colors.status[kind].onFill : colors.onPrimarySoft;
  return (
    <View
      testID="avatar"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }]}>
      <Text maxFontSizeMultiplier={1.2} style={[named === 'lg' ? type.heading : type.bodyStrong, { color: foreground }]}>{initials(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
});
