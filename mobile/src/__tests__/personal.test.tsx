import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Linking, StyleSheet } from 'react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { light } from '@/theme/colors';

import Personal from '../../app/(app)/(tabs)/settings/personal';

const mockPush = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
const mockPost = jest.fn();
const mockClear = jest.fn();
const mockRefreshMe = jest.fn();
const mockSignOut = jest.fn();
let mockManage = false;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    me: { id: 'u-2', name: 'Ayşe', memberships: [{ pensionId: 'p-1' }, { pensionId: 'p-2' }] },
    activePensionId: 'p-1',
    activeMembership: { pensionId: 'p-1', pensionName: 'Köy Pansiyon', role: 'EDITOR', notificationsEnabled: false },
    refreshMe: (...a: unknown[]) => mockRefreshMe(...a),
    signOut: (...a: unknown[]) => mockSignOut(...a),
  }),
  useCan: () => ({ edit: true, manage: mockManage }),
}));
jest.mock('@/session/activePension', () => ({
  activePension: { clear: (...a: unknown[]) => mockClear(...a) },
}));
let mockPushDenied = false;
jest.mock('@/notifications/push', () => ({ usePushDenied: () => mockPushDenied }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
let mockUpdateId: string | null = null;
let mockEmbedded = false;
jest.mock('expo-updates', () => ({
  get updateId() {
    return mockUpdateId;
  },
  get isEmbeddedLaunch() {
    return mockEmbedded;
  },
}));
jest.mock('@/api/client', () => ({
  api: {
    PATCH: (...args: unknown[]) => mockPatch(...args),
    DELETE: (...args: unknown[]) => mockDelete(...args),
    POST: (...args: unknown[]) => mockPost(...args),
  },
}));

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockManage = false;
  mockPushDenied = false;
  mockUpdateId = null;
  mockEmbedded = false;
  mockPatch.mockResolvedValue({ response: { ok: true, status: 204 } });
  mockDelete.mockResolvedValue({ response: { ok: true, status: 204 } });
  mockClear.mockResolvedValue(undefined);
  mockRefreshMe.mockResolvedValue(undefined);
});

test('personal notification switch is gone', async () => {
  await render(wrap(<Personal />));
  expect(screen.queryByLabelText('Bana bildirim gönder')).toBeNull();
  expect(screen.queryByText('Bana bildirim gönder')).toBeNull();
});

test('leavingClearsActivePension', async () => {
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Pansiyondan ayrıl' }));
  expect(mockDelete).not.toHaveBeenCalled();

  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Pansiyondan ayrıl' }));
  await waitFor(() => expect(mockRefreshMe).toHaveBeenCalledTimes(1));
  expect(mockDelete.mock.calls[0][1].params.path).toEqual({ pid: 'p-1' });
  expect(mockClear).toHaveBeenCalledTimes(1);
  expect(mockPush).not.toHaveBeenCalled();
});

test('denied notification permission shows a row that opens system settings', async () => {
  mockPushDenied = true;
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  await render(wrap(<Personal />));
  expect(screen.getByText('Bildirim izni kapalı')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Sistem ayarlarını aç' }));
  expect(openSettings).toHaveBeenCalledTimes(1);
});

test('permission row is hidden when permission is not denied', async () => {
  await render(wrap(<Personal />));
  expect(screen.queryByText('Bildirim izni kapalı')).toBeNull();
});

test('owner does not see leave button', async () => {
  mockManage = true;
  await render(wrap(<Personal />));
  expect(screen.queryByRole('button', { name: 'Pansiyondan ayrıl' })).toBeNull();
});

test('sign out is busy while running, so a second tap does not sign out twice', async () => {
  let finish!: () => void;
  mockSignOut.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await render(wrap(<Personal />));
  // Not awaited: the press only settles once sign-out finishes.
  const first = fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  finish();
  await first;
});

test('switch pension button appears with several memberships', async () => {
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Çalışılan pansiyonu değiştir' }));
  expect(mockPush).toHaveBeenCalledWith('/choose-pension');
});

test('settings shows version and update id', async () => {
  mockUpdateId = 'a1b2c3d4-e5f6-7890-abcd-ef0123456789';
  await render(wrap(<Personal />));
  expect(screen.getByText('Sürüm 1.0.0 · a1b2c3d')).toBeTruthy();
});

test('settings shows built-in when running the embedded bundle', async () => {
  mockUpdateId = 'a1b2c3d4-e5f6-7890-abcd-ef0123456789';
  mockEmbedded = true;
  await render(wrap(<Personal />));
  expect(screen.getByText('Sürüm 1.0.0 · yerleşik')).toBeTruthy();
});

test('test push button posts and reports success', async () => {
  mockPost.mockResolvedValue({ data: { sent: 1, failed: 0 }, response: { ok: true, status: 200 } });
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Deneme bildirimi gönder' }));
  expect(await screen.findByText('Gönderildi. Birkaç saniye içinde gelmeli.')).toBeOnTheScreen();
  expect(mockPost.mock.calls[0][0]).toBe('/api/me/devices/test');
});

test('test push failure shows the provider error', async () => {
  mockPost.mockResolvedValue({
    data: { sent: 0, failed: 1, error: 'InvalidCredentials' },
    response: { ok: true, status: 200 },
  });
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Deneme bildirimi gönder' }));
  expect(await screen.findByText('Gönderilemedi: InvalidCredentials')).toBeOnTheScreen();
});

test('test push without a registered device explains what to do', async () => {
  mockPost.mockResolvedValue({ error: { code: 'NO_DEVICE' }, response: { ok: false, status: 409 } });
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Deneme bildirimi gönder' }));
  expect(
    await screen.findByText('Bu telefon bildirim için kayıtlı değil. Bildirim iznini açıp uygulamayı yeniden aç.'),
  ).toBeOnTheScreen();
});

test('test push rate limit asks to wait', async () => {
  mockPost.mockResolvedValue({ error: { code: 'TOO_MANY_REQUESTS' }, response: { ok: false, status: 429 } });
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Deneme bildirimi gönder' }));
  expect(await screen.findByText('Biraz bekleyip tekrar dene.')).toBeOnTheScreen();
});

test('test push with the push service down shows the unavailable text', async () => {
  mockPost.mockResolvedValue({ error: { code: 'PUSH_UNAVAILABLE' }, response: { ok: false, status: 503 } });
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Deneme bildirimi gönder' }));
  expect(
    await screen.findByText('Bildirim servisine şu an ulaşılamıyor. Biraz sonra tekrar deneyin.'),
  ).toBeOnTheScreen();
});

test('test push with nothing sent and nothing failed shows the not-registered text', async () => {
  mockPost.mockResolvedValue({ data: { sent: 0, failed: 0 }, response: { ok: true, status: 200 } });
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Deneme bildirimi gönder' }));
  expect(
    await screen.findByText('Bu telefon bildirim için kayıtlı değil. Bildirim iznini açıp uygulamayı yeniden aç.'),
  ).toBeOnTheScreen();
});

test('leave is a danger button (red text) like every destructive action', async () => {
  await render(wrap(<Personal />));
  const leave = screen.getByRole('button', { name: 'Pansiyondan ayrıl' });
  expect(StyleSheet.flatten(within(leave).getByText('Pansiyondan ayrıl').props.style).color).toBe(light.danger);
});
