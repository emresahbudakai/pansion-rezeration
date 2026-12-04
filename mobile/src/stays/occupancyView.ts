import * as SecureStore from 'expo-secure-store';

export type OccupancyView = 'table' | 'search';

const KEY = 'occupancyView';

/** The last selected Tablo/Ara view, so the tab opens where the user left it. */
export const occupancyView = {
  async get(): Promise<OccupancyView> {
    const v = await SecureStore.getItemAsync(KEY);
    return v === 'search' ? 'search' : 'table';
  },
  async set(view: OccupancyView): Promise<void> {
    await SecureStore.setItemAsync(KEY, view);
  },
};
