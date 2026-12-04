import { registerDevice, type RegisterDeviceDeps } from './registerDevice';

jest.mock('./pushTokenStore', () => ({ pushTokenStore: { set: jest.fn(async () => {}) } }));

function deps(over: Partial<RegisterDeviceDeps> = {}): RegisterDeviceDeps {
  return {
    isDevice: true,
    executionEnvironment: 'standalone',
    projectId: 'proj-1',
    platform: 'android',
    getPermission: jest.fn(async () => 'granted' as const),
    requestPermission: jest.fn(async () => 'granted' as const),
    getToken: jest.fn(async () => 'ExponentPushToken[x]'),
    put: jest.fn(async () => {}),
    ...over,
  };
}

test('Expo Go is skipped', async () => {
  const d = deps({ executionEnvironment: 'storeClient' });
  expect(await registerDevice(d)).toBe('skipped');
  expect(d.put).not.toHaveBeenCalled();
});

test('missing projectId is skipped', async () => {
  const d = deps({ projectId: undefined });
  expect(await registerDevice(d)).toBe('skipped');
  expect(d.put).not.toHaveBeenCalled();
});

test('emulator is skipped', async () => {
  const d = deps({ isDevice: false });
  expect(await registerDevice(d)).toBe('skipped');
  expect(d.put).not.toHaveBeenCalled();
});

test('denied permission is not asked again', async () => {
  const d = deps({ getPermission: jest.fn(async () => 'denied' as const) });
  expect(await registerDevice(d)).toBe('denied');
  expect(d.requestPermission).not.toHaveBeenCalled();
  expect(d.put).not.toHaveBeenCalled();
});

test('registers with upper-case platform', async () => {
  const d = deps();
  expect(await registerDevice(d)).toBe('registered');
  expect(d.put).toHaveBeenCalledWith({ expoToken: 'ExponentPushToken[x]', platform: 'ANDROID' });
});
