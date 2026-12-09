import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import '@/i18n';

import Pension from '../../app/(app)/(tabs)/settings/pension';
import Settings from '../../app/(app)/(tabs)/settings/index';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockRefreshMe = jest.fn();
let mockRole = 'OWNER';

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    activePensionId: 'p-1',
    activeMembership: { pensionId: 'p-1', pensionName: 'Köy Pansiyonu', role: mockRole },
    me: { name: 'Ali' },
    signOut: jest.fn(),
    refreshMe: mockRefreshMe,
  }),
  useCan: () => ({ edit: mockRole !== 'VIEWER', manage: mockRole === 'OWNER' }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
}));
let mockPicked = '14:50';
jest.mock('@/ui/TimeField', () => ({
  TimeField: ({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onChange(mockPicked)}>
        <Text>{`${label}=${value}`}</Text>
      </Pressable>
    );
  },
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
  },
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const pension = {
  id: 'p-1',
  name: 'Köy Pansiyonu',
  countryCode: 'TR',
  timezone: 'Europe/Istanbul',
  locationUrl: 'https://maps.app.goo.gl/abc',
  morningTime: '08:00',
  eveningTime: '20:00',
  depositTracking: false,
  myRole: 'OWNER',
};

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = 'OWNER';
  mockGet.mockResolvedValue(ok(pension));
  mockPatch.mockResolvedValue(ok(pension));
});

test('time fields are pickers, not text inputs, and patch the picked time', async () => {
  await render(wrap(<Pension />));
  const morning = await screen.findByRole('button', { name: 'Sabah bildirim saati' });
  expect(screen.getByText('Sabah bildirim saati=08:00')).toBeOnTheScreen();
  await fireEvent.press(morning);
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ morningTime: '14:50' });
  await waitFor(() => expect(mockRefreshMe).toHaveBeenCalled());
  expect(mockBack).toHaveBeenCalled();
});

test('a failing session refresh after a saved patch still goes back without an error', async () => {
  mockRefreshMe.mockRejectedValueOnce(new Error('offline'));
  await render(wrap(<Pension />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Sabah bildirim saati' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).toBeNull();
});

test('country and timezone are not shown', async () => {
  await render(wrap(<Pension />));
  await screen.findByLabelText('Konum linki');
  expect(screen.queryByText('Ülke')).toBeNull();
  expect(screen.queryByText('Saat dilimi')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Türkiye' })).toBeNull();
});

test('clearing location link sends empty string', async () => {
  await render(wrap(<Pension />));
  const link = await screen.findByLabelText('Konum linki');
  await fireEvent.changeText(link, '  ');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ locationUrl: '' });
});

test('a failed save keeps the form', async () => {
  await render(wrap(<Pension />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Akşam bildirim saati' }));
  mockPatch.mockResolvedValue({ error: { code: 'INVALID_URL' }, response: { ok: false, status: 400 } });
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByText('Bağlantı adresi geçersiz.')).toBeOnTheScreen();
  expect(screen.getByText('Akşam bildirim saati=14:50')).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();
});

test('failed load shows retry instead of an empty form', async () => {
  mockGet.mockResolvedValueOnce({ error: { code: 'INTERNAL_ERROR' }, response: { ok: false, status: 500 } });
  await render(wrap(<Pension />));
  expect(await screen.findByRole('button', { name: 'Tekrar dene' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Pansiyon adı')).toBeNull();
});

test('viewer never sees pension settings row', async () => {
  mockRole = 'VIEWER';
  await render(<Settings />);
  expect(screen.queryByText('Pansiyon')).toBeNull();
  expect(screen.queryByText('Odalar')).toBeNull();
  expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeOnTheScreen();
});

test('owner sees pension and rooms rows', async () => {
  await render(<Settings />);
  await fireEvent.press(screen.getByText('Pansiyon'));
  expect(mockPush).toHaveBeenCalledWith('/settings/pension');
  expect(screen.getByText('Odalar')).toBeOnTheScreen();
});

// --- Plan 9 redesign ---
test('pension form: save sits in the action bar and deposit tracking is a checkbox', async () => {
  await render(wrap(<Pension />));
  await screen.findByLabelText('Konum linki');
  expect(within(screen.getByTestId('action-bar')).getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: 'Kapora takibi', checked: false })).toBeOnTheScreen();
  const deposit = screen.getByRole('checkbox', { name: 'Kapora takibi' });
  await fireEvent.press(deposit);
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ depositTracking: true });
});

test('settings index: rows are list rows grouped under section headers', async () => {
  await render(<Settings />);
  expect(screen.getByRole('header', { name: 'Yönetim' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Hesap' })).toBeOnTheScreen();
  for (const name of ['Pansiyon', 'Odalar', 'Ekip', 'Kişisel']) {
    expect(within(screen.getByRole('button', { name })).getByTestId('icon-chevron-forward')).toBeOnTheScreen();
  }
});

test('settings index: a viewer has no Yönetim section', async () => {
  mockRole = 'VIEWER';
  await render(<Settings />);
  expect(screen.queryByRole('header', { name: 'Yönetim' })).toBeNull();
  expect(screen.getByRole('header', { name: 'Hesap' })).toBeOnTheScreen();
});
