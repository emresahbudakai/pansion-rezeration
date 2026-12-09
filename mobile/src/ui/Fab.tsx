import { Pressable, StyleSheet } from 'react-native';

import { elevation, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon } from './Icon';

/** Edge length (dp); lists add this plus space.lg of bottom padding so the button never covers the last item. */
export const FAB_SIZE = 48;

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
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
