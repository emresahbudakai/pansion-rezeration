import { pushTokenStore } from './pushTokenStore';

export type RegisterDeviceDeps = {
  isDevice: boolean;
  executionEnvironment: string;
  projectId: string | undefined;
  platform: 'ios' | 'android';
  /** Android: the channel must exist before the permission prompt and the token request. */
  ensureChannel: () => Promise<void>;
  getPermission: () => Promise<'granted' | 'denied' | 'undetermined'>;
  requestPermission: () => Promise<'granted' | 'denied'>;
  getToken: (projectId: string) => Promise<string>;
  put: (body: { expoToken: string; platform: 'IOS' | 'ANDROID' }) => Promise<void>;
};

/**
 * Registers this device for push. Skipped silently in Expo Go ('storeClient'), on emulators and without an EAS projectId.
 * A denied permission is never asked again (the user changes it in system settings).
 */
export async function registerDevice(deps: RegisterDeviceDeps): Promise<'registered' | 'skipped' | 'denied'> {
  if (!deps.isDevice || deps.executionEnvironment === 'storeClient' || !deps.projectId) return 'skipped';
  await deps.ensureChannel();
  let permission = await deps.getPermission();
  if (permission === 'denied') return 'denied';
  if (permission === 'undetermined') permission = await deps.requestPermission();
  if (permission !== 'granted') return 'denied';
  const token = await deps.getToken(deps.projectId);
  await deps.put({ expoToken: token, platform: deps.platform === 'ios' ? 'IOS' : 'ANDROID' });
  await pushTokenStore.set(token);
  return 'registered';
}
