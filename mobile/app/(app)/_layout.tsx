import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useNotificationRouting } from '@/notifications/useNotificationRouting';
import { useStackScreenOptions } from '@/ui/stackOptions';

// Only reachable when resolveStartRoute returns '/occupancy' (see the root layout).
export default function AppLayout() {
  useNotificationRouting();
  const { t } = useTranslation();
  const screenOptions = useStackScreenOptions();
  // Forms cover the tabs as full-screen modals. The form draws the header back arrow itself (FormCancel) and ends with a "Vazgeç" button.
  const form = (title: string) => ({ headerShown: true, title, presentation: 'fullScreenModal' as const });
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="stays/new" options={form(t('stays.newTitle'))} />
      <Stack.Screen name="stays/[sid]/edit" options={form(t('stays.editTitle'))} />
      <Stack.Screen name="settings/room/new" options={form(t('settings.addRoom'))} />
    </Stack>
  );
}
