import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Share, StyleSheet } from 'react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { light } from '@/theme/colors';

import Invite from '../../app/(app)/(tabs)/settings/invite/[iid]';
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
let invites: { code: string; name?: string | null; role: string; expiresAt: string }[] = [];
let mockIid = 'AAAA1111';

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockManage, manage: mockManage }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  useLocalSearchParams: () => ({ uid: mockUid, iid: mockIid }),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
    DELETE: (...args: unknown[]) => mockDelete(...args),
  },
}));

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const members = [
  { userId: 'u-1', name: 'Baba', role: 'OWNER', notificationsEnabled: true },
  { userId: 'u-2', name: 'Ayşe', role: 'EDITOR', notificationsEnabled: true },
];
const pension = { id: 'p-1', name: 'Köy Pansiyon', timezone: 'Europe/Istanbul' };

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockManage = true;
  mockUid = 'u-2';
  mockIid = 'AAAA1111';
  invites = [
    { code: 'AAAA1111', name: 'Ayşe Hanım', role: 'EDITOR', expiresAt: inHours(20) },
    { code: 'BBBB2222', name: null, role: 'VIEWER', expiresAt: inHours(30) },
  ];
  mockGet.mockImplementation(async (path: string) =>
    ok(path.endsWith('/members') ? members : path.endsWith('/invites') ? invites : pension),
  );
  mockPost.mockResolvedValue(ok({ code: 'ABCD1234', name: 'Mehmet', role: 'EDITOR', expiresAt: '2026-12-10T10:00:00Z' }));
  mockPatch.mockResolvedValue(ok({}));
  mockDelete.mockResolvedValue({ response: { ok: true, status: 204 } });
});

const inviteCalls = () => mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/invites');

test('team lists invites as compact rows: name, days left, no code on the page', async () => {
  await render(wrap(<Team />));
  expect(await screen.findByText('Ayşe Hanım')).toBeOnTheScreen();
  expect(screen.getByText('İsimsiz')).toBeOnTheScreen();
  expect(screen.getByText('1 gün kaldı')).toBeOnTheScreen();
  expect(screen.getByText('2 gün kaldı')).toBeOnTheScreen();
  expect(screen.queryByText('AAAA1111')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Paylaş' })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: /Ayşe Hanım/ }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings/invite/[iid]', params: { iid: 'AAAA1111' } });
});

test('creating asks who it is for first; the name is required, then it posts and opens the invite', async () => {
  await render(wrap(<Team />));
  await screen.findByText('Ayşe Hanım');
  await fireEvent.press(within(screen.getByTestId('action-bar')).getByRole('button', { name: 'Davet oluştur' }));
  const sheet = screen.getByTestId('sheet');
  const submit = within(sheet).getByRole('button', { name: 'Davet oluştur' });
  expect(within(sheet).getByLabelText('Kimin için?')).toBeOnTheScreen();
  expect(submit).toBeDisabled();
  // The two roles share the row equally.
  for (const name of ['Düzenleyici', 'Görüntüleyici']) {
    expect(StyleSheet.flatten(within(sheet).getByRole('radio', { name }).props.style)).toMatchObject({ flex: 1, alignItems: 'center' });
  }

  await fireEvent.changeText(within(sheet).getByLabelText('Kimin için?'), '   ');
  expect(submit).toBeDisabled();
  await fireEvent.changeText(within(sheet).getByLabelText('Kimin için?'), ' Mehmet ');
  await fireEvent.press(within(sheet).getByRole('radio', { name: 'Görüntüleyici' }));
  await fireEvent.press(submit);

  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings/invite/[iid]', params: { iid: 'ABCD1234' } }));
  expect(mockPost.mock.calls[0][1].body).toEqual({ role: 'VIEWER', name: 'Mehmet' });
  expect(screen.queryByTestId('sheet')).toBeNull();
});

test('invite detail shows the code big, shares it, and revoking asks first, deletes, refreshes and goes back', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await render(wrap(<Invite />));
  expect(await screen.findByText('AAAA1111')).toBeOnTheScreen();
  expect(screen.getByText('Ayşe Hanım')).toBeOnTheScreen();
  expect(screen.getByText('Düzenleyebilir')).toBeOnTheScreen();
  expect(screen.getByText(/^1 gün kaldı · .* tarihine kadar$/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Paylaş' }));
  const message = share.mock.calls[0][0].message as string;
  expect(message).toContain('AAAA1111');
  expect(message).toContain('Köy Pansiyon');

  const before = inviteCalls().length;
  await fireEvent.press(screen.getByRole('button', { name: 'İptal et' }));
  expect(screen.getByTestId('dialog')).toBeOnTheScreen();
  expect(mockDelete).not.toHaveBeenCalled();
  invites = invites.slice(1);
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'İptal et' }));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  expect(mockDelete.mock.calls[0][1].params.path).toEqual({ pid: 'p-1', code: 'AAAA1111' });
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(inviteCalls().length).toBeGreaterThan(before);
});

test('a failed revoke stays on the invite and shows the error', async () => {
  mockDelete.mockResolvedValue({ error: { code: 'INVITE_NOT_FOUND' }, response: { ok: false, status: 404 } });
  await render(wrap(<Invite />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'İptal et' }));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  expect(await screen.findByRole('button', { name: 'İptal et' })).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();
});

test('an invite that is gone says so', async () => {
  mockIid = 'ZZZZ9999';
  await render(wrap(<Invite />));
  expect(await screen.findByText('Davet bulunamadı.')).toBeOnTheScreen();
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
  expect(screen.queryByRole('button', { name: 'Davet oluştur' })).toBeNull();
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
  await render(wrap(<Member />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Ekipten çıkar' }));

  expect(screen.getByTestId('dialog')).toBeOnTheScreen();
  expect(mockDelete).not.toHaveBeenCalled();

  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Ekipten çıkar' }));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  expect(mockDelete.mock.calls[0][1].params.path).toEqual({ pid: 'p-1', uid: 'u-2' });
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

// --- Plan 9 redesign ---
const colorOf = (button: ReturnType<typeof screen.getByRole>, name: string) => StyleSheet.flatten(within(button).getByText(name).props.style).color;

test('team: create sits in the action bar, members have chevrons; invite: share is secondary, revoke is danger', async () => {
  await render(wrap(<Team />));
  await screen.findByText('Ayşe Hanım');
  expect(within(screen.getByTestId('action-bar')).getByRole('button', { name: 'Davet oluştur' })).toBeOnTheScreen();
  expect(within(screen.getByRole('button', { name: /^A.*Ayşe Düzenleyici/ })).getByTestId('icon-chevron-forward')).toBeOnTheScreen();
});

test('invite: share is outlined primary, revoke is danger', async () => {
  await render(wrap(<Invite />));
  const revoke = await screen.findByRole('button', { name: 'İptal et' });
  expect(colorOf(revoke, 'İptal et')).toBe(light.danger);
  expect(colorOf(screen.getByRole('button', { name: 'Paylaş' }), 'Paylaş')).toBe(light.primary);
});

test('member: role choice is a radio group and removing is a danger button', async () => {
  await render(wrap(<Member />));
  expect(await screen.findByRole('radio', { name: 'Düzenleyici', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Görüntüleyici', checked: false })).toBeOnTheScreen();
  expect(colorOf(screen.getByRole('button', { name: 'Ekipten çıkar' }), 'Ekipten çıkar')).toBe(light.danger);
});
