import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { title: string; onPress: () => void; disabled?: boolean; /** Defaults to the title. */ accessibilityLabel?: string };

/** A light action (the header's Bugün, a list card's Geldi): soft primary pill, 48 dp tall to touch. */
export function Pill({ title, onPress, disabled = false, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.touch, disabled && styles.inactive]}>
      <View testID="pill" style={[styles.pill, { backgroundColor: colors.primarySoft }]}>
        <Text style={[type.bodyStrong, { color: colors.onPrimarySoft }]}>{title}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { minWidth: hit.min, minHeight: hit.min, alignItems: 'center', justifyContent: 'center' },
  inactive: { opacity: 0.45 },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs },
});
