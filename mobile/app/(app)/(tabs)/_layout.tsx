import type { ColorValue } from 'react-native';
import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { type as typeTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, type IconName } from '@/ui/Icon';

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
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabel: tabLabel,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}>
      <Tabs.Screen name="(occupancy)" options={{ title: t('tabs.occupancy'), tabBarIcon: tabIcon('occupancy') }} />
      <Tabs.Screen name="(today)" options={{ title: t('tabs.today'), tabBarIcon: tabIcon('today') }} />
      <Tabs.Screen name="(guests)" options={{ title: t('tabs.guests'), tabBarIcon: tabIcon('guests') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings'), tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}
