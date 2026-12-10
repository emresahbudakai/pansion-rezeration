import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { appleCredential, appleSignInAvailable, forgetAppleName } from './apple';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'standalone' },
  ExecutionEnvironment: { StoreClient: 'storeClient', Standalone: 'standalone' },
}));
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));

const signIn = AppleAuthentication.signInAsync as jest.Mock;
const first = { user: 'u1', identityToken: 'id-1', fullName: { givenName: 'Ayşe', familyName: 'Kaya' } };
const later = { user: 'u1', identityToken: 'id-2', fullName: { givenName: null, familyName: null } };

beforeEach(() => mockStore.clear());

test('available on an iPhone, not on Android and not in Expo Go', () => {
  const os = Platform.OS;
  const set = (v: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => v });
  set('ios');
  expect(appleSignInAvailable()).toBe(true);
  Object.assign(Constants, { executionEnvironment: 'storeClient' });
  expect(appleSignInAvailable()).toBe(false);
  Object.assign(Constants, { executionEnvironment: 'standalone' });
  set('android');
  expect(appleSignInAvailable()).toBe(false);
  set(os);
});

test('cancelling is not an error; anything else is', async () => {
  signIn.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }));
  await expect(appleCredential()).resolves.toBeNull();
  signIn.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_REQUEST_FAILED' }));
  await expect(appleCredential()).rejects.toMatchObject({ code: 'ERR_REQUEST_FAILED' });
});

test('the name Apple gives only once is kept for a retry, until the server has it', async () => {
  signIn.mockResolvedValueOnce(first);
  await expect(appleCredential()).resolves.toEqual({ idToken: 'id-1', name: 'Ayşe Kaya' });

  signIn.mockResolvedValue(later);
  await expect(appleCredential()).resolves.toEqual({ idToken: 'id-2', name: 'Ayşe Kaya' });

  await forgetAppleName();
  await expect(appleCredential()).resolves.toEqual({ idToken: 'id-2', name: null });
});

test("another Apple account does not get the kept name", async () => {
  signIn.mockResolvedValueOnce(first);
  await appleCredential();
  signIn.mockResolvedValueOnce({ ...later, user: 'u2' });
  await expect(appleCredential()).resolves.toEqual({ idToken: 'id-2', name: null });
});
