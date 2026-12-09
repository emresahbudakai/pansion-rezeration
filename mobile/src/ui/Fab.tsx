import { Pressable, StyleSheet } from 'react-native';

import { elevation, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon } from './Icon';

type Props = { onPress: () => void; accessibilityLabel: string };

/** The one "+" create action: bottom-right of its screen container (the tab bar is outside the screen). */
export function Fab({ onPress, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.fab, { backgroundColor: colors.primary }, elevation(colors)]}>
      <Icon name="add" size={24} color={colors.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: space.lg,
    bottom: space.lg,
    width: 48,
    height: 48,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
