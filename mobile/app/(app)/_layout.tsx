import { Stack } from 'expo-router';

// Only reachable when resolveStartRoute returns '/occupancy' (see the root layout).
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
