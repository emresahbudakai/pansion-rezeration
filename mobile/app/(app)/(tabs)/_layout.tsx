import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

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
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}>
      <Tabs.Screen name="(occupancy)" options={{ title: t('tabs.occupancy') }} />
      <Tabs.Screen name="(today)" options={{ title: t('tabs.today') }} />
      <Tabs.Screen name="(guests)" options={{ title: t('tabs.guests') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
    </Tabs>
  );
}
