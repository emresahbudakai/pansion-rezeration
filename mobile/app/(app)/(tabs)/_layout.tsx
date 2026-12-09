import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';
import { Icon, type IconName } from '@/ui/Icon';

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
        tabBarLabelStyle: { fontWeight: '700' },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}>
      <Tabs.Screen name="(occupancy)" options={{ title: t('tabs.occupancy'), tabBarIcon: tabIcon('occupancy') }} />
      <Tabs.Screen name="(today)" options={{ title: t('tabs.today'), tabBarIcon: tabIcon('today') }} />
      <Tabs.Screen name="(guests)" options={{ title: t('tabs.guests'), tabBarIcon: tabIcon('guests') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings'), tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}
