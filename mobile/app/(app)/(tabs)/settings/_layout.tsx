import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useStackScreenOptions } from '@/ui/stackOptions';

/** The Ayarlar tab's own stack: its pages open inside the tab, so the tab bar stays. */
export const unstable_settings = { anchor: 'index' };

export default function SettingsLayout() {
  const { t } = useTranslation();
  const screenOptions = useStackScreenOptions();
  const pushed = (title: string) => ({ headerShown: true, title });
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="pension" options={pushed(t('settings.pension'))} />
      <Stack.Screen name="rooms" options={pushed(t('settings.rooms'))} />
      <Stack.Screen name="archived-rooms" options={pushed(t('settings.archivedRooms'))} />
      <Stack.Screen name="room/[rid]" options={pushed(t('settings.roomTitle'))} />
      <Stack.Screen name="group/[gid]" options={pushed(t('settings.groupTitle'))} />
      <Stack.Screen name="team" options={pushed(t('settings.team'))} />
      <Stack.Screen name="member/[uid]" options={pushed(t('team.memberTitle'))} />
      <Stack.Screen name="invite/[iid]" options={pushed(t('team.inviteTitle'))} />
      <Stack.Screen name="personal" options={pushed(t('settings.personal'))} />
      <Stack.Screen name="delete-account" options={pushed(t('deleteAccount.title'))} />
    </Stack>
  );
}
