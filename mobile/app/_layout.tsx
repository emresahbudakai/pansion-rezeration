import Ionicons from '@expo/vector-icons/Ionicons';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import '@/i18n';
import { errorMessage } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import { configureNotificationHandler } from '@/notifications/push';
import { AccessRemovedNotice } from '@/session/AccessRemovedNotice';
import { resolveStartRoute, type StartRoute } from '@/session/resolveStartRoute';
import { SessionProvider, useSession } from '@/session/SessionProvider';
import { applyThemePreference, loadThemePreference } from '@/theme/themePreference';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { DialogProvider } from '@/ui/Dialog';
import { OfflineBanner } from '@/ui/OfflineBanner';
import { useStackScreenOptions } from '@/ui/stackOptions';

// Module scope: foreground notifications show everywhere, also during onboarding and loading.
configureNotificationHandler();

// Which top-level route group each start route lives in.
const GROUP: Record<Exclude<StartRoute, 'loading'>, string> = {
  '/update-required': 'update-required',
  '/sign-in': 'sign-in',
  '/onboarding': 'onboarding',
  '/choose-pension': 'choose-pension',
  '/occupancy': '(app)',
};

function Loading() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { startError, retryStart } = useSession();
  return (
    <View style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: colors.background }]}>
      {startError != null ? (
        <>
          <Text style={[type.body, { color: colors.text }]}>{errorMessage(startError, t)}</Text>
          <Button title={t('common.retry')} variant="secondary" fullWidth onPress={retryStart} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.primary} />
          <Text style={[type.body, { color: colors.textMuted }]}>{t('common.loading')}</Text>
        </>
      )}
    </View>
  );
}

function Gate() {
  const { t } = useTranslation();
  const screenOptions = useStackScreenOptions();
  const session = useSession();
  const segments = useSegments() as string[];

  const route: StartRoute =
    session.status === 'loading'
      ? 'loading'
      : resolveStartRoute({
          versionOk: session.versionOk,
          signedIn: session.status === 'signedIn',
          memberships: session.me?.memberships ?? null,
          activePensionId: session.activePensionId,
        });

  // The pension chooser also stays reachable once a pension is active (switching pensions from settings).
  // 'setup' (first-time pension setup) and 'onboarding' (create/join screens finishing their own navigation)
  // stay reachable too: creating a pension makes the route '/occupancy' before the screen moves on to /setup.
  const allowed =
    route === '/occupancy'
      ? [GROUP[route], 'choose-pension', 'setup', 'onboarding']
      : route === 'loading'
        ? []
        : [GROUP[route]];
  const misplaced = route !== 'loading' && !allowed.includes(segments[0]);

  return (
    <>
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="onboarding/create" options={{ headerShown: true, title: t('onboarding.createTitle') }} />
        <Stack.Screen name="onboarding/join" options={{ headerShown: true, title: t('onboarding.joinTitle') }} />
        {/* Pushed from settings: needs a way back. First-run setup is the only screen, so no header. */}
        <Stack.Screen
          name="setup/index"
          options={({ route }) => ({
            headerShown: (route.params as { mode?: string } | undefined)?.mode === 'addGroup',
            title: t('settings.addGroup'),
          })}
        />
        {/* Opened from personal settings it has somewhere to go back to; as the start route it does not. */}
        <Stack.Screen
          name="choose-pension"
          options={({ navigation }) => ({ headerShown: navigation.canGoBack(), title: t('pension.choose') })}
        />
      </Stack>
      {misplaced ? <Redirect href={route} /> : null}
      {route === 'loading' ? <Loading /> : null}
    </>
  );
}

export default function RootLayout() {
  // Icons are invisible until the font is in. A load error must not block startup, so only wait while it is pending.
  const [fontsLoaded, fontsError] = useFonts(Ionicons.font);
  // The saved theme is applied before the first paint, so a chosen dark theme does not flash light on cold start.
  const [themeReady, setThemeReady] = useState(false);
  useEffect(() => {
    loadThemePreference().then((pref) => {
      applyThemePreference(pref);
      setThemeReady(true);
    });
  }, []);
  if ((!fontsLoaded && fontsError == null) || !themeReady) return null;
  return (
    <KeyboardProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <StatusBar style="auto" />
          <OfflineBanner />
          <DialogProvider>
            {/* Own container: the loading overlay fills it and leaves the banner above visible. */}
            <View style={styles.fill}>
              <Gate />
            </View>
            <AccessRemovedNotice />
          </DialogProvider>
        </SessionProvider>
      </QueryClientProvider>
    </KeyboardProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg },
});
