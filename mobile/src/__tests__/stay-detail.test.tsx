import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { Linking, Share, StyleSheet } from 'react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { addDays, formatRange, todayIn } from '@/stays/dates';
import { dark, light } from '@/theme/colors';

import StayDetail from '../../app/(app)/(tabs)/(occupancy,today,guests)/stays/[sid]/index';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
let mockEdit = true;
let mockPicked: Record<string, string> = {};
let depositTracking = false;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ sid: 'S1' }),
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
  },
}));
// The native picker is replaced by a button that "picks" mockPicked[label]; its text shows the lowest day allowed.
jest.mock('@/ui/DateField', () => ({
  DateField: ({ label, value, minimumDay, disabled, onChange }: { label: string; value: string; minimumDay?: string; disabled?: boolean; onChange: (d: string) => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{ disabled: !!disabled }} onPress={() => onChange(mockPicked[label])}>
        <Text>{`${label}=${value} min=${minimumDay ?? ''}`}</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/ui/TimeField', () => ({
  TimeField: ({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onChange(mockPicked[label])}>
        <Text>{`${label}=${value}`}</Text>
      </Pressable>
    );
  },
}));

const TZ = 'Europe/Istanbul';
const today = todayIn(TZ);
const checkOut = addDays(today, 3);
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const conflict = (body: unknown) => ({ error: body, response: { ok: false, status: 409 } });

type Stay = Record<string, unknown> & { status: string; siblings: unknown[] };
const baseStay = (): Stay => ({
  id: 'S1',
  bookingId: 'B1',
  roomId: 'r-1',
  checkIn: today,
  checkOut,
  guestCount: 2,
  status: 'CONFIRMED',
  paymentReceived: false,
  depositReceived: false,
  roomName: '101',
  guest: { id: 'G1', name: 'Ali Veli', phone: '+905321112233', note: 'Konyalı' },
  siblings: [],
  // 11:20 UTC is 14:20 in Istanbul.
  lastChange: { userName: 'Ahmet', at: '2026-12-03T11:20:00Z' },
});
const sibling = (stayId: string, roomName: string, guestCount: number, status = 'CONFIRMED') => ({
  stayId,
  roomId: `r-${roomName}`,
  roomName,
  checkIn: today,
  checkOut,
  guestCount,
  status,
});

let stay: Stay;
let postResults: Record<string, () => unknown>;
let client: QueryClient;

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

const stayGets = () => mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/stays/{sid}');
const posts = (path: string) => mockPost.mock.calls.filter((c) => c[0] === path);

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  mockPicked = {};
  depositTracking = false;
  stay = baseStay();
  postResults = {};
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') {
      return ok({
        id: 'p-1',
        name: 'Köy Pansiyon',
        timezone: TZ,
        locationUrl: 'https://maps.example/x',
        depositTracking,
        countryCode: 'TR',
        morningTime: '08:00',
        eveningTime: '20:00',
        myRole: 'OWNER',
      });
    }
    if (path === '/api/pensions/{pid}/stays/{sid}') return ok(JSON.parse(JSON.stringify(stay)));
    throw new Error(`unexpected GET ${path}`);
  });
  mockPost.mockImplementation(async (path: string) => {
    const result = postResults[path];
    if (result) return result();
    throw new Error(`unexpected POST ${path}`);
  });
  mockPatch.mockImplementation(async () => ok({}));
});

afterEach(() => {
  client?.clear();
  jest.restoreAllMocks();
});

test('shows guest, room, dates, nights and last change', async () => {
  await render(wrap(<StayDetail />));

  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.getByText('+905321112233')).toBeOnTheScreen();
  expect(screen.getByText('Konyalı')).toBeOnTheScreen();
  expect(screen.getByText('Oda 101')).toBeOnTheScreen();
  expect(screen.getByText(formatRange(today, checkOut))).toBeOnTheScreen();
  expect(screen.getByText('3 gece')).toBeOnTheScreen();
  expect(screen.getByText('2 kişi')).toBeOnTheScreen();
  expect(screen.getByLabelText('Bekleniyor')).toBeOnTheScreen();
  expect(screen.getByText('Son değişiklik: Ahmet, 3 Ara 14:20')).toBeOnTheScreen();
});

const CHECK_IN = '/api/pensions/{pid}/stays/check-in';

test('single room check-in posts only this stay and refreshes', async () => {
  // A sibling arriving tomorrow is not a check-in target: no sheet.
  stay.siblings = [{ ...sibling('S2', '102', 1), checkIn: addDays(today, 1) }];
  postResults[CHECK_IN] = () => {
    stay.status = 'CHECKED_IN';
    return ok([]);
  };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geldi' }));

  await waitFor(() => expect(posts(CHECK_IN)).toHaveLength(1));
  expect(posts(CHECK_IN)[0][1]).toEqual({ params: { path: { pid: 'p-1' } }, body: { stayIds: ['S1'] } });
  expect(screen.queryByText('Hangi odalar geldi?')).toBeNull();
  await waitFor(() => expect(stayGets().length).toBeGreaterThanOrEqual(2));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Geldi' })).toBeNull());
  expect(screen.getByLabelText('Geldi')).toBeOnTheScreen(); // the status badge
});

test('two rooms open the sheet; only the ticked rooms are checked in', async () => {
  stay.siblings = [sibling('S2', '102', 1)];
  postResults[CHECK_IN] = () => {
    stay.status = 'CHECKED_IN';
    return ok([]);
  };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geldi' }));

  expect(await screen.findByText('Hangi odalar geldi?')).toBeOnTheScreen();
  expect(mockPost).not.toHaveBeenCalled();
  const room1 = screen.getByRole('checkbox', { name: 'Oda 101' });
  const room2 = screen.getByRole('checkbox', { name: 'Oda 102' });
  expect(room1).toBeChecked();
  expect(room2).toBeChecked();

  // No room ticked: nothing to confirm.
  await fireEvent.press(room1);
  await fireEvent.press(room2);
  expect(screen.getByRole('button', { name: 'Tamam' })).toBeDisabled();
  await fireEvent.press(room1);
  expect(room2).not.toBeChecked();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));

  await waitFor(() => expect(posts(CHECK_IN)).toHaveLength(1));
  expect(posts(CHECK_IN)[0][1]).toEqual({ params: { path: { pid: 'p-1' } }, body: { stayIds: ['S1'] } });
  await waitFor(() => expect(screen.queryByText('Hangi odalar geldi?')).toBeNull());
});

test('deposit row offers Ekle and saves the deposit fields', async () => {
  depositTracking = true;
  mockPatch.mockImplementation(async () => {
    stay.depositReceived = true;
    stay.depositAmountMinor = 150000;
    stay.currency = 'TRY';
    return ok({ stay: {}, overriddenStayIds: [] });
  });
  await render(wrap(<StayDetail />));
  expect(await screen.findByText('Kapora: Alınmadı')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Ekle' }));

  // Adding a deposit: the switch starts on.
  expect(screen.getByRole('switch', { name: 'Kapora alındı' })).toHaveProp('value', true);
  await fireEvent.changeText(screen.getByLabelText('Kapora tutarı (TL)'), '1500');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][0]).toBe('/api/pensions/{pid}/stays/{sid}');
  expect(mockPatch.mock.calls[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { overrideOptions: false, depositReceived: true, depositAmountMinor: 150000 },
  });
  expect(await screen.findByText('Kapora: ₺1.500')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Değiştir' })).toBeOnTheScreen();
  expect(screen.queryByRole('switch', { name: 'Kapora alındı' })).toBeNull();
});

test('stale deposit save keeps the typed amount and re-reads the stay', async () => {
  depositTracking = true;
  mockPatch.mockImplementation(async () => conflict({ code: 'STAY_CHANGED' }));
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Ekle' }));
  await fireEvent.changeText(screen.getByLabelText('Kapora tutarı (TL)'), '1500');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect((await screen.findAllByText(/Bu kayıt az önce başka biri tarafından değiştirildi/)).length).toBeGreaterThan(0);
  await waitFor(() => expect(stayGets().length).toBeGreaterThanOrEqual(2));
  expect(screen.getByLabelText('Kapora tutarı (TL)')).toHaveProp('value', '1500');
});

test('viewer sees the deposit row without its button', async () => {
  depositTracking = true;
  mockEdit = false;
  stay.depositReceived = true;
  stay.depositAmountMinor = 150050;
  stay.currency = 'TRY';
  await render(wrap(<StayDetail />));
  expect(await screen.findByText('Kapora: ₺1.500,50')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Değiştir' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ekle' })).toBeNull();
});

test('cancelled stay hides the deposit row', async () => {
  depositTracking = true;
  stay.status = 'CANCELLED';
  stay.cancelReason = 'CANCELLED';
  await render(wrap(<StayDetail />));
  expect(await screen.findByLabelText('İptal')).toBeOnTheScreen();
  expect(screen.queryByText(/Kapora/)).toBeNull();
});

test('payment toggles received', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/payment'] = () => {
    stay.paymentReceived = true;
    return ok({});
  };
  await render(wrap(<StayDetail />));
  expect(await screen.findByText('Ödeme durumu')).toBeOnTheScreen();
  expect(screen.getByText('Alınmadı')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Ödeme alındı' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/payment')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/payment')[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { received: true },
  });
  expect(await screen.findByText('Alındı')).toBeOnTheScreen();

  // And back.
  postResults['/api/pensions/{pid}/stays/{sid}/payment'] = () => {
    stay.paymentReceived = false;
    return ok({});
  };
  await fireEvent.press(screen.getByRole('button', { name: 'Ödeme alınmadı olarak işaretle' }));
  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/payment')).toHaveLength(2));
  expect(posts('/api/pensions/{pid}/stays/{sid}/payment')[1][1].body).toEqual({ received: false });
});

test('cancel with siblings asks scope', async () => {
  stay.siblings = [sibling('S2', '102', 1)];
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => ok({ cancelledStayIds: ['S1', 'S2'] });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));

  const dialog = within(screen.getByTestId('dialog'));
  expect(mockPost).not.toHaveBeenCalled();
  expect(dialog.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Sadece bu oda', 'Bütün rezervasyon', 'Vazgeç']);
  await fireEvent.press(dialog.getByRole('button', { name: 'Bütün rezervasyon' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { reason: 'CANCELLED', scope: 'BOOKING' },
  });
});

test('cancel without siblings asks only confirmation', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => ok({ cancelledStayIds: ['S1'] });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));

  expect(within(screen.getByTestId('dialog')).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['İptal et', 'Vazgeç']);
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Vazgeç' }));
  expect(mockPost).not.toHaveBeenCalled();
});

test('cancel then undo restores', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => {
    stay.status = 'CANCELLED';
    stay.cancelReason = 'CANCELLED';
    return ok({ cancelledStayIds: ['S1'] });
  };
  postResults['/api/pensions/{pid}/stays/restore'] = () => {
    stay.status = 'CONFIRMED';
    stay.cancelReason = null;
    return ok([]);
  };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'İptal et' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')[0][1].body).toEqual({ reason: 'CANCELLED', scope: 'STAY' });
  expect(await screen.findByText('Rezervasyon iptal edildi.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/restore')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/restore')[0][1]).toEqual({
    params: { path: { pid: 'p-1' } },
    body: { stayIds: ['S1'] },
  });
  expect(screen.queryByText('Rezervasyon iptal edildi.')).toBeNull();
  expect(await screen.findByRole('button', { name: 'İptal et' })).toBeOnTheScreen();
});

test('the scroll view survives cancel and undo (no jump to the top)', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => {
    stay.status = 'CANCELLED';
    stay.cancelReason = 'CANCELLED';
    return ok({ cancelledStayIds: ['S1'] });
  };
  postResults['/api/pensions/{pid}/stays/restore'] = () => {
    stay.status = 'CONFIRMED';
    stay.cancelReason = null;
    return ok([]);
  };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));
  const scroll = screen.getByTestId('screen-scroll');
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'İptal et' }));
  expect(await screen.findByText('Rezervasyon iptal edildi.')).toBeOnTheScreen();
  expect(screen.getByTestId('screen-scroll')).toBe(scroll);
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
  expect(await screen.findByRole('button', { name: 'İptal et' })).toBeOnTheScreen();
  expect(screen.getByTestId('screen-scroll')).toBe(scroll);
});

test('undoAfterRoomTakenShowsConflict', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => {
    stay.status = 'CANCELLED';
    stay.cancelReason = 'CANCELLED';
    return ok({ cancelledStayIds: ['S1'] });
  };
  postResults['/api/pensions/{pid}/stays/restore'] = () =>
    conflict({
      code: 'STAY_CONFLICT',
      conflicts: [
        { roomId: 'r-1', roomName: '101', stayId: 'S9', guestName: 'Fatma Yılmaz', checkIn: addDays(today, -1), checkOut, status: 'CONFIRMED' },
      ],
      freeRooms: [{ roomId: 'r-3', name: '103', beds: 2, groupId: 'g-1' }],
    });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'İptal et' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geri al' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/restore')).toHaveLength(1));
  expect(await screen.findByText('Oda 101 bu tarihlerde dolu')).toBeOnTheScreen();
  expect(screen.getByText('İptal geri alınamadı, rezervasyon iptal edilmiş olarak kaldı.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() => expect(screen.queryByTestId('dialog')).toBeNull());
  // Still cancelled: the badge says so and only sharing is offered.
  expect(screen.getByLabelText('İptal')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'İptal et' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Geldi' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Paylaş' })).toBeOnTheScreen();
});

test('share message contains pension, dates and rooms', async () => {
  stay.siblings = [sibling('S2', '102', 1), sibling('S3', '103', 4, 'CANCELLED')];
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Paylaş' }));

  expect(share).toHaveBeenCalledTimes(1);
  const message = share.mock.calls[0][0].message as string;
  expect(message).toContain('Köy Pansiyon');
  expect(message).toContain(formatRange(today, checkOut));
  expect(message).toContain('(3 gece)');
  expect(message).toContain('Oda 101, 2 kişi');
  expect(message).toContain('Oda 102, 1 kişi');
  expect(message).not.toContain('103');
  expect(message).toContain('https://maps.example/x');
});

test('viewerSeesNoChangeButtons', async () => {
  mockEdit = false;
  stay.status = 'OPTION';
  stay.optionExpiresAt = '2030-01-01T15:00:00Z';
  await render(wrap(<StayDetail />));
  await screen.findByText('Ali Veli');

  // Only the top row: calling, writing and sharing work for viewers too.
  const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string);
  expect(labels).toEqual(['Ara', 'WhatsApp', 'Paylaş']);
  expect(screen.queryByTestId('action-bar')).toBeNull();
  for (const name of ['Geldi', 'Ödeme alındı', 'Kesinleştir', 'Süreyi uzat', 'Boşalt', 'Gelmedi', 'İptal et']) {
    expect(screen.queryByRole('button', { name })).toBeNull();
  }
});

test('Ara and WhatsApp buttons open the phone', async () => {
  mockEdit = false; // calling works for viewers too
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Ara' }));
  expect(open).toHaveBeenLastCalledWith('tel:+905321112233');
  await fireEvent.press(screen.getByRole('button', { name: 'WhatsApp' }));
  expect(open).toHaveBeenLastCalledWith('https://wa.me/905321112233');
});

test('without a phone only Paylaş stays in the top row', async () => {
  stay.guest = { id: 'G1', name: 'Ali Veli', phone: null, note: null };
  await render(wrap(<StayDetail />));
  await screen.findByText('Ali Veli');
  const tiles = within(screen.getByTestId('action-tiles')).getAllByRole('button');
  expect(tiles.map((b) => b.props.accessibilityLabel)).toEqual(['Paylaş']);
});

test('a checked-in stay puts Ödeme alındı first in the bar', async () => {
  stay.status = 'CHECKED_IN';
  await render(wrap(<StayDetail />));
  const bar = await screen.findByTestId('action-bar');
  expect(within(bar).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Ödeme alındı', 'Uzat', 'Düzenle', 'Henüz gelmedi olarak işaretle', 'İptal et']);
});

test('an option stay puts Kesinleştir first, then Ödeme alındı', async () => {
  stay.status = 'OPTION';
  stay.optionExpiresAt = '2030-01-01T15:00:00Z';
  stay.checkIn = addDays(today, 3);
  stay.checkOut = addDays(today, 4);
  await render(wrap(<StayDetail />));
  const bar = await screen.findByTestId('action-bar');
  expect(within(bar).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
    'Kesinleştir',
    'Ödeme alındı',
    'Uzat',
    'Düzenle',
    'Süreyi uzat',
    'Boşalt',
    'İptal et',
  ]);
});

test('a paid checked-in stay has no primary: the payment reversal comes first, outlined', async () => {
  stay.status = 'CHECKED_IN';
  stay.paymentReceived = true;
  await render(wrap(<StayDetail />));
  const bar = await screen.findByTestId('action-bar');
  expect(within(bar).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Ödeme alınmadı olarak işaretle', 'Uzat', 'Düzenle', 'Henüz gelmedi olarak işaretle', 'İptal et']);
  expect(flat(within(bar).getByRole('button', { name: 'Ödeme alınmadı olarak işaretle' })).backgroundColor).toBeUndefined();
});

test('a paid confirmed stay on a later day has no primary either', async () => {
  stay.paymentReceived = true;
  stay.checkIn = addDays(today, 2);
  stay.checkOut = addDays(today, 4);
  await render(wrap(<StayDetail />));
  const bar = await screen.findByTestId('action-bar');
  expect(within(bar).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Ödeme alınmadı olarak işaretle', 'Uzat', 'Düzenle', 'İptal et']);
});

test('a cancelled stay has no action bar, only sharing', async () => {
  stay.status = 'CANCELLED';
  stay.cancelReason = 'CANCELLED';
  await render(wrap(<StayDetail />));
  await screen.findByLabelText('İptal');
  expect(screen.queryByTestId('action-bar')).toBeNull();
  expect(screen.getByRole('button', { name: 'Paylaş' })).toBeOnTheScreen();
});

const flat = (el: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(el.props.style as ReactNative.StyleProp<ReactNative.TextStyle>) ?? {}) as ReactNative.TextStyle;

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('look in %s', (scheme, colors) => {
  beforeEach(() => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
  });

  test('header, top row and one primary action, first of the buttons', async () => {
    await render(wrap(<StayDetail />));
    expect(await screen.findByText('AV', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('+905321112233')).toBeOnTheScreen();

    const tiles = within(screen.getByTestId('action-tiles')).getAllByRole('button');
    expect(tiles.map((b) => b.props.accessibilityLabel)).toEqual(['Ara', 'WhatsApp', 'Paylaş']);

    // The first action (Geldi) is the only filled button; İptal et is outlined red at the end.
    const bar = screen.getByTestId('action-bar');
    const inBar = within(bar).getAllByRole('button');
    expect(inBar.map((b) => b.props.accessibilityLabel)).toEqual(['Geldi', 'Ödeme alındı', 'Uzat', 'Düzenle', 'İptal et']);
    expect(flat(inBar[0]).backgroundColor).toBe(colors.primary);
    expect(flat(inBar[4]).backgroundColor).toBeUndefined();
    expect(flat(within(bar).getByText('İptal et')).color).toBe(colors.danger);
    for (const name of ['Ödeme alındı', 'Uzat', 'Düzenle']) {
      const button = screen.getByRole('button', { name });
      expect(flat(button).borderColor).toBe(colors.primary);
      expect(flat(button).backgroundColor).toBeUndefined();
    }
    expect(screen.queryByRole('button', { name: 'Paylaş' })).toBe(tiles[2]);
  });
});

test('sibling room opens its stay', async () => {
  stay.siblings = [sibling('S2', '102', 1)];
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: /Oda 102/ }));
  expect(mockPush).toHaveBeenCalledWith('/stays/S2');
});

test('guest name opens the guest', async () => {
  mockEdit = false; // the guest screen is readable by viewers too
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('link', { name: 'Ali Veli' }));
  expect(mockPush).toHaveBeenCalledWith('/guests/G1');
});

test('option expiry extends to the picked pension time', async () => {
  stay.status = 'OPTION';
  stay.optionExpiresAt = '2030-01-01T15:00:00Z';
  // A later arrival: the default end is tomorrow 18:00, whatever the time of day now.
  stay.checkIn = addDays(today, 3);
  stay.checkOut = addDays(today, 4);
  postResults['/api/pensions/{pid}/stays/{sid}/option-expiry'] = () => ok({});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Süreyi uzat' }));
  mockPicked = { 'Opsiyon bitiş saati': '20:30' };
  await fireEvent.press(screen.getByRole('button', { name: 'Opsiyon bitiş saati' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Süreyi kaydet' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/option-expiry')).toHaveLength(1));
  // Default day is tomorrow in the pension's zone; 20:30 Istanbul is 17:30Z.
  expect(posts('/api/pensions/{pid}/stays/{sid}/option-expiry')[0][1].body).toEqual({
    optionExpiresAt: `${addDays(today, 1)}T17:30:00.000Z`,
  });
});

test('release option cancels with OPTION_RELEASED', async () => {
  stay.status = 'OPTION';
  stay.optionExpiresAt = '2030-01-01T15:00:00Z';
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => ok({ cancelledStayIds: ['S1'] });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Boşalt' }));
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Boşalt' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')[0][1].body).toEqual({ reason: 'OPTION_RELEASED', scope: 'STAY' });
});

test('stale write shows the changed message and re-reads the stay', async () => {
  postResults[CHECK_IN] = () => conflict({ code: 'STAY_CHANGED' });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geldi' }));

  expect(await screen.findByText(/Bu kayıt az önce başka biri tarafından değiştirildi/)).toBeOnTheScreen();
  // Shown right above the bar's buttons, not at the end of the scrolling content.
  expect(within(screen.getByTestId('action-bar')).getByRole('alert')).toHaveTextContent(/başka biri tarafından değiştirildi/);
  await waitFor(() => expect(stayGets().length).toBeGreaterThanOrEqual(2));
});

test('new checkout picker under Uzat cannot shorten the stay', async () => {
  const picker = 'Yeni çıkış tarihi';
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Uzat' }));
  // The picker starts after the current departure.
  expect(screen.getByText(`${picker}=${checkOut} min=${addDays(checkOut, 1)}`)).toBeOnTheScreen();

  // An earlier day (or the same one) writes nothing: a mis-tap frees no nights.
  mockPicked = { [picker]: addDays(checkOut, -1) };
  await fireEvent.press(screen.getByRole('button', { name: picker }));
  mockPicked = { [picker]: checkOut };
  await fireEvent.press(screen.getByRole('button', { name: picker }));
  expect(mockPatch).not.toHaveBeenCalled();

  // A later day still extends.
  mockPicked = { [picker]: addDays(checkOut, 2) };
  await fireEvent.press(screen.getByRole('button', { name: picker }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ checkOut: addDays(checkOut, 2), overrideOptions: false });
});

test('new checkout picker is disabled while a write is pending', async () => {
  const picker = 'Yeni çıkış tarihi';
  mockPatch.mockImplementation(() => new Promise(() => {}));
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Uzat' }));
  expect(screen.getByRole('button', { name: picker })).toBeEnabled();

  await fireEvent.press(screen.getByRole('button', { name: '+1 gece' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: picker })).toBeDisabled());
});

test('a mistaken Geldi is undone: posts this stay and Geldi comes back', async () => {
  const UNDO = '/api/pensions/{pid}/stays/undo-check-in';
  stay.status = 'CHECKED_IN';
  postResults[UNDO] = () => {
    stay.status = 'CONFIRMED';
    return ok([]);
  };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Henüz gelmedi olarak işaretle' }));
  await waitFor(() => expect(posts(UNDO)).toHaveLength(1));
  expect(posts(UNDO)[0][1]).toEqual({ params: { path: { pid: 'p-1' } }, body: { stayIds: ['S1'] } });
  expect(await screen.findByRole('button', { name: 'Geldi' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Henüz gelmedi olarak işaretle' })).toBeNull();
});
