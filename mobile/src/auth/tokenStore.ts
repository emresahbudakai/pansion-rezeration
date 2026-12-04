import * as SecureStore from 'expo-secure-store';

export type Tokens = { accessToken: string; refreshToken: string; accessExpiresAt: string };

const KEY = 'tokens';

export const tokenStore = {
  async load(): Promise<Tokens | null> {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Tokens;
    } catch {
      return null;
    }
  },
  async save(t: Tokens): Promise<void> {
    await SecureStore.setItemAsync(KEY, JSON.stringify(t));
  },
  async clear(): Promise<void> {
    await SecureStore.deleteItemAsync(KEY);
  },
};
