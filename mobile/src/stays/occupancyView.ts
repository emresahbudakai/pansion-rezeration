import * as SecureStore from 'expo-secure-store';

export type OccupancyView = 'table' | 'day' | 'search';

const KEY = 'occupancyView';

/** The last selected Çizelge/Gün/Ara view, so the tab opens where the user left it. */
export const occupancyView = {
  async get(): Promise<OccupancyView> {
    const v = await SecureStore.getItemAsync(KEY);
    return v === 'search' || v === 'day' ? v : 'table';
  },
  async set(view: OccupancyView): Promise<void> {
    await SecureStore.setItemAsync(KEY, view);
  },
};
