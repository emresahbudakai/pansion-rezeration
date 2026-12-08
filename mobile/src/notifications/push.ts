import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { api } from '@/api/client';
import { unwrap } from '@/api/errors';
import i18n from '@/i18n';

import { pushTokenStore } from './pushTokenStore';
import { registerDevice } from './registerDevice';

/** Foreground presentation for the whole app; called once from the root layout. */
export function configureNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Android channel; idempotent. Must complete before the permission prompt and the token request. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  // Channel settings are immutable once created, hence a new id instead of changing 'default'. Matches the backend's channelId.
  await Notifications.setNotificationChannelAsync('reservations', {
    name: i18n.t('notifications.channelName'),
    importance: AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
  });
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

let pending: Promise<void> | null = null;

/** Fire-and-forget: never throws, never blocks sign-in. */
export function registerPush(): Promise<void> {
  const run = (async () => {
    try {
      await registerDevice({
        isDevice: Device.isDevice,
        executionEnvironment: Constants.executionEnvironment,
        projectId: projectId(),
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        ensureChannel,
        getPermission: async () => (await Notifications.getPermissionsAsync()).status,
        requestPermission: async () =>
          (await Notifications.requestPermissionsAsync()).granted ? 'granted' : 'denied',
        getToken: async (id) => (await Notifications.getExpoPushTokenAsync({ projectId: id })).data,
        put: async (body) => {
          unwrap(await api.PUT('/api/me/devices', { body }));
        },
      });
    } catch {
      // Push is optional; registration is retried at the next sign-in or app start.
    }
  })();
  pending = run;
  void run.finally(() => {
    if (pending === run) pending = null;
  });
  return run;
}

/** Removes the server-side registration of the stored token; tolerates failure. */
export async function unregisterPush(): Promise<void> {
  // A registration still in flight would store its token after we cleared it: wait for it first.
  await pending?.catch(() => {});
  try {
    const token = await pushTokenStore.get();
    if (!token) return;
    await api.POST('/api/me/devices/unregister', { body: { expoToken: token } });
  } catch {
    // Offline or already expired: the backend drops dead tokens on its own.
  } finally {
    await pushTokenStore.clear().catch(() => {});
  }
}

/** True when the OS permission was denied (re-checked when the app returns to the foreground). */
export function usePushDenied(): boolean {
  const [denied, setDenied] = useState(false);
  const check = useCallback(() => {
    Notifications.getPermissionsAsync().then(
      (p) => setDenied(p.status === 'denied'),
      () => {},
    );
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [check]);
  return denied;
}
