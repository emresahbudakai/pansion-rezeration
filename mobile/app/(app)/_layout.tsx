import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useNotificationRouting } from '@/notifications/useNotificationRouting';
import { useStackScreenOptions } from '@/ui/stackOptions';

// Only reachable when resolveStartRoute returns '/occupancy' (see the root layout).
export default function AppLayout() {
  useNotificationRouting();
  const { t } = useTranslation();
  const screenOptions = useStackScreenOptions();
  // Pushed screens get the native header: a title and a visible back button (iOS has no hardware back).
  const pushed = (title: string) => ({ headerShown: true, title });
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="settings/pension" options={pushed(t('settings.pension'))} />
      <Stack.Screen name="settings/rooms" options={pushed(t('settings.rooms'))} />
      <Stack.Screen name="settings/archived-rooms" options={pushed(t('settings.archivedRooms'))} />
      <Stack.Screen name="settings/room/[rid]" options={pushed(t('settings.roomTitle'))} />
      <Stack.Screen name="settings/room/new" options={pushed(t('settings.addRoom'))} />
      <Stack.Screen name="settings/group/[gid]" options={pushed(t('settings.groupTitle'))} />
      <Stack.Screen name="settings/team" options={pushed(t('settings.team'))} />
      <Stack.Screen name="settings/member/[uid]" options={pushed(t('team.memberTitle'))} />
      <Stack.Screen name="settings/personal" options={pushed(t('settings.personal'))} />
      <Stack.Screen name="stays/new" options={pushed(t('stays.newTitle'))} />
      <Stack.Screen name="stays/[sid]/index" options={pushed(t('stays.title'))} />
      <Stack.Screen name="stays/[sid]/edit" options={pushed(t('stays.editTitle'))} />
      <Stack.Screen name="guests/[gid]" options={pushed(t('guests.title'))} />
    </Stack>
  );
}
