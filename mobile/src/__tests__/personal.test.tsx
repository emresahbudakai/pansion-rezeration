import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Alert, Linking } from 'react-native';

import '@/i18n';

import Personal from '../../app/(app)/settings/personal';

const mockPush = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
const mockClear = jest.fn();
const mockRefreshMe = jest.fn();
let mockManage = false;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    me: { id: 'u-2', name: 'Ayşe', memberships: [{ pensionId: 'p-1' }, { pensionId: 'p-2' }] },
    activePensionId: 'p-1',
    activeMembership: { pensionId: 'p-1', pensionName: 'Köy Pansiyon', role: 'EDITOR', notificationsEnabled: false },
    refreshMe: (...a: unknown[]) => mockRefreshMe(...a),
    signOut: jest.fn(),
  }),
  useCan: () => ({ edit: true, manage: mockManage }),
}));
jest.mock('@/session/activePension', () => ({
  activePension: { clear: (...a: unknown[]) => mockClear(...a) },
}));
let mockPushDenied = false;
jest.mock('@/notifications/push', () => ({ usePushDenied: () => mockPushDenied }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('@/api/client', () => ({
  api: {
    PATCH: (...args: unknown[]) => mockPatch(...args),
    DELETE: (...args: unknown[]) => mockDelete(...args),
  },
}));

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockManage = false;
  mockPushDenied = false;
  mockPatch.mockResolvedValue({ response: { ok: true, status: 204 } });
  mockDelete.mockResolvedValue({ response: { ok: true, status: 204 } });
  mockClear.mockResolvedValue(undefined);
  mockRefreshMe.mockResolvedValue(undefined);
});

test('notification switch sends notificationsEnabled', async () => {
  await render(wrap(<Personal />));
  await fireEvent(screen.getByLabelText('Bana bildirim gönder'), 'valueChange', true);
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ notificationsEnabled: true });
  expect(mockPatch.mock.calls[0][1].params.path).toEqual({ pid: 'p-1' });
});

test('leavingClearsActivePension', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Pansiyondan ayrıl' }));
  expect(mockDelete).not.toHaveBeenCalled();

  alert.mock.calls[0][2]!.find((b) => b.style === 'destructive')!.onPress!();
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

test('switch pension button appears with several memberships', async () => {
  await render(wrap(<Personal />));
  await fireEvent.press(screen.getByRole('button', { name: 'Çalışılan pansiyonu değiştir' }));
  expect(mockPush).toHaveBeenCalledWith('/choose-pension');
});
