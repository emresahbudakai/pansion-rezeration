import { Appearance } from 'react-native';

import { applyThemePreference, loadThemePreference, saveThemePreference } from './themePreference';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
}));

let setScheme: jest.SpyInstance;
beforeEach(() => {
  mockStore.clear();
  setScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});
afterEach(() => setScheme.mockRestore());

test('defaults to system', async () => {
  expect(await loadThemePreference()).toBe('system');
});

test('save applies and persists, load reads it back', async () => {
  await saveThemePreference('dark');
  expect(setScheme).toHaveBeenCalledWith('dark');
  expect(await loadThemePreference()).toBe('dark');
});

test('system resets the override', () => {
  applyThemePreference('system');
  expect(setScheme).toHaveBeenCalledWith('auto');
});

test('unknown stored value and read failure fall back to system', async () => {
  mockStore.set('themePreference', 'purple');
  expect(await loadThemePreference()).toBe('system');
  const SecureStore = jest.requireMock('expo-secure-store');
  SecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore invalidated'));
  expect(await loadThemePreference()).toBe('system');
});
