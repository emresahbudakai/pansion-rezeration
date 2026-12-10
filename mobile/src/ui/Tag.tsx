import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  onPress?: () => void;
  /** A chip that deletes something: outlined in red, like the danger Button. */
  danger?: boolean;
  /** Defaults to the label. */
  accessibilityLabel?: string;
};

/**
 * A small soft-primary label (e.g. "3 kez geldi" inside the name field). With `onPress` it is a small tappable chip
 * (e.g. a search-history entry); the touch area is at least hit.min tall, the pill centred in it.
 */
export function Tag({ label, onPress, danger = false, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const body = (
    <View testID="tag" style={[styles.tag, danger ? { borderColor: colors.danger } : { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }]}>
      <Text style={[type.small, { color: danger ? colors.danger : colors.onPrimarySoft }]}>{label}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} style={styles.touch}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tag: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.xs, flexShrink: 1 },
  touch: { minHeight: hit.min, justifyContent: 'center', flexShrink: 1 },
});
