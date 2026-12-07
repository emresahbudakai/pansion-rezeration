import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';

import Pension from '../../app/(app)/settings/pension';
import Settings from '../../app/(app)/(tabs)/settings';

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

test('pension form patches only changed fields', async () => {
  await render(wrap(<Pension />));
  const morning = await screen.findByLabelText('Sabah bildirim saati');
  await fireEvent.changeText(morning, '7:30');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ morningTime: '07:30' });
  await waitFor(() => expect(mockRefreshMe).toHaveBeenCalled());
  expect(mockBack).toHaveBeenCalled();
});

test('a failing session refresh after a saved patch still goes back without an error', async () => {
  mockRefreshMe.mockRejectedValueOnce(new Error('offline'));
  await render(wrap(<Pension />));
  await fireEvent.changeText(await screen.findByLabelText('Sabah bildirim saati'), '07:00');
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

test('invalid time blocks saving and a failed save keeps the form', async () => {
  await render(wrap(<Pension />));
  const evening = await screen.findByLabelText('Akşam bildirim saati');
  await fireEvent.changeText(evening, '25:00');
  expect(screen.getByText(/SS:dd biçiminde/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();

  await fireEvent.changeText(evening, '21');
  mockPatch.mockResolvedValue({ error: { code: 'INVALID_URL' }, response: { ok: false, status: 400 } });
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByText('Bağlantı adresi geçersiz.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Akşam bildirim saati').props.value).toBe('21');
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
  expect(screen.queryByText('Odalar ve gruplar')).toBeNull();
  expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeOnTheScreen();
});

test('owner sees pension and rooms rows', async () => {
  await render(<Settings />);
  await fireEvent.press(screen.getByText('Pansiyon'));
  expect(mockPush).toHaveBeenCalledWith('/settings/pension');
  expect(screen.getByText('Odalar ve gruplar')).toBeOnTheScreen();
});
