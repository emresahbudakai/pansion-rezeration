import { Stack } from 'expo-router';

import { useNotificationRouting } from '@/notifications/useNotificationRouting';

// Only reachable when resolveStartRoute returns '/occupancy' (see the root layout).
export default function AppLayout() {
  useNotificationRouting();
  return <Stack screenOptions={{ headerShown: false }} />;
}
