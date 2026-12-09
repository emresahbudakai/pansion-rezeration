import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon } from './Icon';

type Props = { label: string; checked: boolean; onPress: () => void };

const BOX = 24;

/** The one tick box: a 48 dp row with a primary-framed square and its label. */
export function Checkbox({ label, checked, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={onPress}
      style={styles.row}>
      <View
        testID="checkbox-box"
        style={[styles.box, { borderColor: colors.primary, backgroundColor: checked ? colors.primary : colors.surface }]}>
        {checked ? <Icon name="checkmark" size={18} color={colors.onPrimary} /> : null}
      </View>
      <Text style={[type.body, styles.label, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hit.min },
  box: { width: BOX, height: BOX, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1 },
});
