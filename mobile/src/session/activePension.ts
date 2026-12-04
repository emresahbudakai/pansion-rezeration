import * as SecureStore from 'expo-secure-store';

const KEY = 'activePensionId';

export const activePension = {
  get(): Promise<string | null> {
    return SecureStore.getItemAsync(KEY);
  },
  async set(id: string): Promise<void> {
    await SecureStore.setItemAsync(KEY, id);
  },
  async clear(): Promise<void> {
    await SecureStore.deleteItemAsync(KEY);
  },
};
