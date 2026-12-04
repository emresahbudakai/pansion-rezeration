import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '@/i18n';

// Geçici: sonraki task'larda oturum/sağlayıcılar buraya gelir.
export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
