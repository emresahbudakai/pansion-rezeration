import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useStackScreenOptions } from '@/ui/stackOptions';

/**
 * One stack per tab for Doluluk, Bugün and Misafirler (array syntax: this layout and the detail screens
 * beside it exist once per group). Stay and guest details open inside the tab they were reached from,
 * so the tab bar stays. A link with no current tab picks the group named in it, e.g. '/(today)/stays/S'.
 */
export const unstable_settings = {
  anchor: 'occupancy',
  today: { anchor: 'today' },
  guests: { anchor: 'guests' },
};

export default function TabStackLayout() {
  const { t } = useTranslation();
  const screenOptions = useStackScreenOptions();
  const pushed = (title: string) => ({ headerShown: true, title });
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="stays/[sid]/index" options={pushed(t('stays.title'))} />
      <Stack.Screen name="guests/[gid]" options={pushed(t('guests.title'))} />
    </Stack>
  );
}
