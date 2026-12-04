import * as SecureStore from 'expo-secure-store';

const KEY = 'pushToken';

export const pushTokenStore = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (token: string) => SecureStore.setItemAsync(KEY, token),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
