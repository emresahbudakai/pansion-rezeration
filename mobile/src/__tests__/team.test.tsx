import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, Share, StyleSheet } from 'react-native';

import '@/i18n';
import { light } from '@/theme/colors';

import Member from '../../app/(app)/(tabs)/settings/member/[uid]';
import Team from '../../app/(app)/(tabs)/settings/team';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
let mockManage = true;
let mockUid = 'u-2';
let invites: { code: string; role: string; expiresAt: string }[] = [];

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
  invites = [
    { code: 'AAAA1111', role: 'EDITOR', expiresAt: '2026-12-10T10:00:00Z' },
    { code: 'BBBB2222', role: 'VIEWER', expiresAt: '2026-12-11T10:00:00Z' },
  ];
  mockGet.mockImplementation(async (path: string) =>
    ok(path.endsWith('/members') ? members : path.endsWith('/invites') ? invites : pension),
  );
  mockPost.mockResolvedValue(ok({ code: 'ABCD1234', role: 'EDITOR', expiresAt: '2026-12-10T10:00:00Z' }));
  mockPatch.mockResolvedValue(ok({}));
  mockDelete.mockResolvedValue({ response: { ok: true, status: 204 } });
});

const inviteCalls = () => mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/invites');

test('owner sees active invites with role and expiry, and shares one', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await render(wrap(<Team />));
  expect(await screen.findByText('AAAA1111')).toBeOnTheScreen();
  expect(screen.getByText('BBBB2222')).toBeOnTheScreen();
  expect(screen.getByText('Düzenleyebilir')).toBeOnTheScreen();
  expect(screen.getByText('Sadece görüntüler')).toBeOnTheScreen();
  // 10:00 UTC is 13:00 in Istanbul (UTC+3)
  expect(screen.getByText(/10\.12\.2026.*13:00 tarihine kadar/)).toBeOnTheScreen();

  await fireEvent.press(screen.getAllByRole('button', { name: 'Paylaş' })[0]);
  expect(share).toHaveBeenCalledTimes(1);
  const message = share.mock.calls[0][0].message as string;
  expect(message).toContain('AAAA1111');
  expect(message).toContain('Köy Pansiyon');
});

test('choosing a role keeps the list; creating refetches it with the chosen role', async () => {
  await render(wrap(<Team />));
  await screen.findByText('AAAA1111');
  const before = inviteCalls().length;
  await fireEvent.press(screen.getByRole('radio', { name: 'Görüntüleyici' }));
  expect(screen.getByText('AAAA1111')).toBeOnTheScreen();
  expect(screen.getByText('BBBB2222')).toBeOnTheScreen();
  expect(inviteCalls().length).toBe(before);

  await fireEvent.press(screen.getByRole('button', { name: 'Davet kodu oluştur' }));
  await waitFor(() => expect(inviteCalls().length).toBeGreaterThan(before));
  expect(mockPost.mock.calls[0][1].body).toEqual({ role: 'VIEWER' });
});

test('revoking an invite asks first, then deletes and drops the row', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<Team />));
  await screen.findByText('AAAA1111');
  await fireEvent.press(screen.getAllByRole('button', { name: 'İptal et' })[0]);
  expect(alert).toHaveBeenCalledTimes(1);
  expect(mockDelete).not.toHaveBeenCalled();

  invites = invites.slice(1);
  alert.mock.calls[0][2]!.find((b) => b.style === 'destructive')!.onPress!();
  await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  expect(mockDelete.mock.calls[0][1].params.path).toEqual({ pid: 'p-1', code: 'AAAA1111' });
  await waitFor(() => expect(screen.queryByText('AAAA1111')).toBeNull());
  expect(screen.getByText('BBBB2222')).toBeOnTheScreen();
});

test('no active invites shows an empty note', async () => {
  invites = [];
  await render(wrap(<Team />));
  expect(await screen.findByText('Aktif davet kodu yok')).toBeOnTheScreen();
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
  expect(screen.queryByRole('radio', { name: 'Düzenleyici' })).toBeNull();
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

test('revoke refreshes the list even when it fails, and a pending revoke blocks a second tap', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let finish!: (v: unknown) => void;
  mockDelete.mockReturnValue(new Promise((r) => (finish = r)));
  await render(wrap(<Team />));
  await screen.findByText('AAAA1111');
  const before = inviteCalls().length;
  await fireEvent.press(screen.getAllByRole('button', { name: 'İptal et' })[0]);
  alert.mock.calls[0][2]!.find((b) => b.style === 'destructive')!.onPress!();
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'İptal et' })[0]).toBeDisabled());
  await fireEvent.press(screen.getAllByRole('button', { name: 'İptal et' })[0]);
  expect(alert).toHaveBeenCalledTimes(1);

  finish({ error: { code: 'INVITE_NOT_FOUND' }, response: { ok: false, status: 404 } });
  await waitFor(() => expect(inviteCalls().length).toBeGreaterThan(before));
  expect(mockDelete).toHaveBeenCalledTimes(1);
});

// --- Plan 9 redesign ---
const colorOf = (button: ReturnType<typeof screen.getByRole>, name: string) => StyleSheet.flatten(within(button).getByText(name).props.style).color;

test('team: role choice is a radio group, create sits in the action bar, revoke is danger, members have chevrons', async () => {
  await render(wrap(<Team />));
  await screen.findByText('AAAA1111');
  expect(screen.getByRole('radio', { name: 'Düzenleyici', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Görüntüleyici', checked: false })).toBeOnTheScreen();
  expect(within(screen.getByTestId('action-bar')).getByRole('button', { name: 'Davet kodu oluştur' })).toBeOnTheScreen();
  const revoke = screen.getAllByRole('button', { name: 'İptal et' })[0];
  expect(colorOf(revoke, 'İptal et')).toBe(light.danger);
  expect(within(screen.getByRole('button', { name: /Ayşe/ })).getByTestId('icon-chevron-forward')).toBeOnTheScreen();
});

test('member: role choice is a radio group and removing is a danger button', async () => {
  await render(wrap(<Member />));
  expect(await screen.findByRole('radio', { name: 'Düzenleyici', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Görüntüleyici', checked: false })).toBeOnTheScreen();
  expect(colorOf(screen.getByRole('button', { name: 'Ekipten çıkar' }), 'Ekipten çıkar')).toBe(light.danger);
});
