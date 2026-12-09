import * as SecureStore from 'expo-secure-store';
import { Appearance } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'themePreference';

/** The saved Sistem/Açık/Koyu choice. Unreadable or unknown values count as 'system'. */
export async function loadThemePreference(): Promise<ThemePreference> {
  try {
    const v = await SecureStore.getItemAsync(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Makes useColorScheme (and native pickers, alerts, status bar) follow the choice; 'auto' hands control back to the system. */
export function applyThemePreference(pref: ThemePreference): void {
  Appearance.setColorScheme(pref === 'system' ? 'auto' : pref);
}

export async function saveThemePreference(pref: ThemePreference): Promise<void> {
  applyThemePreference(pref);
  await SecureStore.setItemAsync(KEY, pref);
}
