import type { ColorValue } from 'react-native';
import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, type as typeTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, type IconName } from '@/ui/Icon';

// The navigator's own bar is 49 dp with the labels at its very bottom, touching Android's button bar.
const TAB_BAR_HEIGHT = 49;
const TAB_BAR_BOTTOM_GAP = space.sm;

// Only the active tab's label is bold.
function tabLabel({ focused, color, children }: { focused: boolean; color: ColorValue; children: string }) {
  return <Text style={{ ...typeTokens.small, color, fontWeight: focused ? typeTokens.heading.fontWeight : typeTokens.body.fontWeight }}>{children}</Text>;
}

const tabIcon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} color={String(color)} size={size} />;
  };

/** Every tab is a stack of its own (see the layouts beside this one), so detail screens keep the tab bar. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabel: tabLabel,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: TAB_BAR_HEIGHT + TAB_BAR_BOTTOM_GAP + bottom,
          paddingBottom: TAB_BAR_BOTTOM_GAP + bottom,
        },
      }}>
      <Tabs.Screen name="(occupancy)" options={{ title: t('tabs.occupancy'), tabBarIcon: tabIcon('occupancy') }} />
      <Tabs.Screen name="(today)" options={{ title: t('tabs.today'), tabBarIcon: tabIcon('today') }} />
      <Tabs.Screen name="(guests)" options={{ title: t('tabs.guests'), tabBarIcon: tabIcon('guests') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings'), tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}
