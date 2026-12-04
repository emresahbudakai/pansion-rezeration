import { useTheme } from '@/theme/useTheme';

/**
 * Stack defaults: no header (tab roots, sign-in, first-run screens draw their own content). Pushed screens
 * turn the native header on per screen so they get a title and a visible back button.
 */
export function useStackScreenOptions() {
  const { colors } = useTheme();
  return {
    headerShown: false,
    headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.primary,
    headerTitleStyle: { color: colors.text },
  };
}
