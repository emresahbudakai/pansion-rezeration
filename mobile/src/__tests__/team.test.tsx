import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Share } from 'react-native';

import '@/i18n';

import Member from '../../app/(app)/settings/member/[uid]';
import Team from '../../app/(app)/settings/team';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
let mockManage = true;
let mockUid = 'u-2';

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockManage, manage: mockManage }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  useLocalSearchParams: () => ({ uid: mockUid }),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
    DELETE: (...args: unknown[]) => mockDelete(...args),
  },
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const members = [
  { userId: 'u-1', name: 'Baba', role: 'OWNER', notificationsEnabled: true },
  { userId: 'u-2', name: 'Ayşe', role: 'EDITOR', notificationsEnabled: true },
];
const pension = { id: 'p-1', name: 'Köy Pansiyon', timezone: 'Europe/Istanbul' };

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockManage = true;
  mockUid = 'u-2';
  mockGet.mockImplementation(async (path: string) => ok(path.endsWith('/members') ? members : pension));
  mockPost.mockResolvedValue(ok({ code: 'ABCD1234', role: 'EDITOR', expiresAt: '2026-12-10T10:00:00Z' }));
  mockPatch.mockResolvedValue(ok({}));
  mockDelete.mockResolvedValue({ response: { ok: true, status: 204 } });
});

test('owner creates invite and shares it', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await render(wrap(<Team />));
  await screen.findByText('Ayşe');
  await fireEvent.press(screen.getByRole('button', { name: 'Davet kodu oluştur' }));

  expect(await screen.findByText('ABCD1234')).toBeOnTheScreen();
  expect(mockPost.mock.calls[0][1].body).toEqual({ role: 'EDITOR' });
  // 10:00 UTC is 13:00 in Istanbul (UTC+3)
  expect(screen.getByText(/10\.12\.2026.*13:00/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Paylaş' }));
  expect(share).toHaveBeenCalledTimes(1);
  const message = share.mock.calls[0][0].message as string;
  expect(message).toContain('ABCD1234');
  expect(message).toContain('Köy Pansiyon');
});

test('non-owner sees members but no invite button', async () => {
  mockManage = false;
  await render(wrap(<Team />));
  expect(await screen.findByText('Ayşe')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Davet kodu oluştur' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Ayşe/ })).toBeNull();
});

test('owner row has no role controls', async () => {
  mockUid = 'u-1';
  await render(wrap(<Member />));
  expect(await screen.findByText('Sahibin rolü değiştirilemez.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Düzenleyici' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ekipten çıkar' })).toBeNull();
});

test('remove member asks confirmation first', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<Member />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Ekipten çıkar' }));

  expect(alert).toHaveBeenCalledTimes(1);
  expect(mockDelete).not.toHaveBeenCalled();

  const buttons = alert.mock.calls[0][2]!;
  buttons.find((b) => b.style === 'destructive')!.onPress!();
  await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  expect(mockDelete.mock.calls[0][1].params.path).toEqual({ pid: 'p-1', uid: 'u-2' });
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});
