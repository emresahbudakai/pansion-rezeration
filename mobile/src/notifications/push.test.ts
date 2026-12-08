import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import '@/i18n';

import { configureNotificationHandler, registerPush, unregisterPush } from './push';

const mockEvents: string[] = [];
let mockStored: string | null = null;
let mockReleasePut: () => void = () => {};

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[x]' })),
}));
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'standalone', expoConfig: { extra: { eas: { projectId: 'proj-1' } } } },
}));
jest.mock('./pushTokenStore', () => ({
  pushTokenStore: {
    get: jest.fn(async () => mockStored),
    set: jest.fn(async (t: string) => {
      mockEvents.push('store.set');
      mockStored = t;
    }),
    clear: jest.fn(async () => {
      mockEvents.push('store.clear');
      mockStored = null;
    }),
  },
}));
jest.mock('@/api/client', () => ({
  api: {
    PUT: jest.fn(
      () =>
        new Promise((resolve) => {
          mockReleasePut = () => {
            mockEvents.push('put.done');
            resolve({ response: { ok: true, status: 204 } });
          };
        }),
    ),
    POST: jest.fn(async (path: string, init: { body: { expoToken: string } }) => {
      mockEvents.push(`post ${path} ${init.body.expoToken}`);
      return { response: { ok: true, status: 204 } };
    }),
  },
}));

test('sign-out waits for an in-flight registration, then unregisters its token', async () => {
  const registration = registerPush();
  await new Promise((r) => setTimeout(r, 0)); // let it reach the PUT
  const unregistration = unregisterPush();
  await new Promise((r) => setTimeout(r, 0));
  expect(mockEvents).toEqual([]); // unregister is still waiting

  mockReleasePut();
  await registration;
  await unregistration;
  expect(mockEvents).toEqual([
    'put.done',
    'store.set',
    'post /api/me/devices/unregister ExponentPushToken[x]',
    'store.clear',
  ]);
  expect(mockStored).toBeNull();
});

test('foreground handler plays the notification sound', async () => {
  configureNotificationHandler();
  const { handleNotification } = (Notifications.setNotificationHandler as jest.Mock).mock.calls[0][0];
  expect(await handleNotification()).toMatchObject({ shouldPlaySound: true });
});

test('android registration creates the high-importance reservations channel', async () => {
  const original = Platform.OS;
  Platform.OS = 'android';
  try {
    const registration = registerPush();
    await new Promise((r) => setTimeout(r, 0));
    mockReleasePut();
    await registration;
  } finally {
    Platform.OS = original;
  }
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
    'reservations',
    expect.objectContaining({ name: 'Rezervasyonlar', importance: 4, sound: 'default', vibrationPattern: expect.any(Array) }),
  );
  expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalledWith('default', expect.anything());
});
