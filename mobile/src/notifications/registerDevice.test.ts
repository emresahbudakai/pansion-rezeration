import { pushTokenStore } from './pushTokenStore';
import { registerDevice, type RegisterDeviceDeps } from './registerDevice';

jest.mock('./pushTokenStore', () => ({ pushTokenStore: { set: jest.fn(async () => {}) } }));

function deps(over: Partial<RegisterDeviceDeps> = {}): RegisterDeviceDeps {
  return {
    isDevice: true,
    executionEnvironment: 'standalone',
    projectId: 'proj-1',
    platform: 'android',
    ensureChannel: jest.fn(async () => {}),
    getPermission: jest.fn(async () => 'granted' as const),
    requestPermission: jest.fn(async () => 'granted' as const),
    getToken: jest.fn(async () => 'ExponentPushToken[x]'),
    put: jest.fn(async () => {}),
    ...over,
  };
}

beforeEach(() => jest.clearAllMocks());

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

test('channel is created before permission and token', async () => {
  const order: string[] = [];
  const d = deps({
    ensureChannel: jest.fn(async () => void order.push('channel')),
    getPermission: jest.fn(async () => (order.push('permission'), 'granted' as const)),
    getToken: jest.fn(async () => (order.push('token'), 'ExponentPushToken[x]')),
  });
  await registerDevice(d);
  expect(order).toEqual(['channel', 'permission', 'token']);
});

test('undetermined permission is requested and then registers', async () => {
  const d = deps({ getPermission: jest.fn(async () => 'undetermined' as const) });
  expect(await registerDevice(d)).toBe('registered');
  expect(d.requestPermission).toHaveBeenCalledTimes(1);
  expect(d.put).toHaveBeenCalledTimes(1);
});

test('refused permission request returns denied without put', async () => {
  const d = deps({
    getPermission: jest.fn(async () => 'undetermined' as const),
    requestPermission: jest.fn(async () => 'denied' as const),
  });
  expect(await registerDevice(d)).toBe('denied');
  expect(d.put).not.toHaveBeenCalled();
});

test('token is stored after a successful put', async () => {
  await registerDevice(deps());
  expect(pushTokenStore.set).toHaveBeenCalledWith('ExponentPushToken[x]');
});
