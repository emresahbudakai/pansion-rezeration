import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Linking, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import '@/i18n';
import { light } from '@/theme/colors';
import { space } from '@/theme/tokens';
import { DialogProvider } from '@/ui/Dialog';
import { FAB_SIZE } from '@/ui/Fab';

import Today from '../../app/(app)/(tabs)/(today)/today';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
let mockEdit = true;
let mockParams: { section?: string; n?: string } = {};

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
  },
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });

const item = (stayId: string, room: string, guest: string, extra: Record<string, unknown> = {}) => ({
  stayId,
  bookingId: `B-${stayId}`,
  roomId: `r-${room}`,
  roomName: room,
  guestName: guest,
  guestPhone: null,
  guestCount: 2,
  checkIn: '2026-12-05',
  checkOut: '2026-12-08',
  nights: 3,
  status: 'CONFIRMED',
  paymentReceived: true,
  optionExpiresAt: null,
  ...extra,
});

type TodayData = {
  date: string;
  arrivals: unknown[];
  departuresTomorrow: unknown[];
  attention: { overdueArrivals: unknown[]; expiredOptions: unknown[] };
};
let data: TodayData;
let freeRooms = 14;
let availabilityFails = false;
let client: QueryClient;

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

const tab = (name: RegExp) => screen.getByRole('tab', { name });
const openDepartures = () => fireEvent.press(tab(/^Yarın çıkacak/));
/** The box of a room; a tap opens its actions. */
const box = (room: string) => screen.findByLabelText(new RegExp(`^Oda ${room}, `));
const openBox = async (room: string) => fireEvent.press(await box(room));
const action = (title: string, room: string, guest: string) => `${title}, Oda ${room}, ${guest}`;
const CHECK_IN = '/api/pensions/{pid}/stays/check-in';
const todayGets = () => mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/today');

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  mockParams = {};
  freeRooms = 14;
  availabilityFails = false;
  data = {
    date: '2026-12-05',
    arrivals: [],
    departuresTomorrow: [],
    attention: { overdueArrivals: [], expiredOptions: [] },
  };
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}/today') return ok(JSON.parse(JSON.stringify(data)));
    if (path === '/api/pensions/{pid}/availability') {
      if (availabilityFails) throw new Error('boom');
      return ok({ nights: 1, optionRoomIds: [], rooms: Array.from({ length: freeRooms }, (_, i) => ({ roomId: `r${i}`, name: `${300 + i}`, beds: 2, groupId: 'g' })) });
    }
    throw new Error(`unexpected GET ${path}`);
  });
  mockPost.mockImplementation(async () => ok({}));
});

afterEach(() => {
  jest.useRealTimers();
  client?.clear();
  jest.restoreAllMocks();
});

test('a missed guest comes first and says since when; an expired option has its own heading', async () => {
  const first = await render(wrap(<Today />));
  expect(await screen.findByText('Bugün gelecek misafir yok')).toBeOnTheScreen();
  expect(screen.queryByText('⚠ Opsiyon süresi doldu')).toBeNull();
  await openDepartures();
  expect(screen.getByText('Yarın çıkacak misafir yok')).toBeOnTheScreen();
  await first.unmount();

  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.attention.overdueArrivals = [
    item('S9', '104', 'Dünkü Kişi', { checkIn: '2026-12-04' }),
    item('S7', '106', 'Eski Kişi', { checkIn: '2026-12-03' }),
  ];
  data.attention.expiredOptions = [
    item('S8', '105', 'Süresi Dolan', { status: 'OPTION', checkIn: '2026-12-20', checkOut: '2026-12-22', optionExpiresAt: '2026-12-04T10:00:00Z' }),
  ];
  await render(wrap(<Today />));
  expect(await screen.findByRole('header', { name: '⚠ Opsiyon süresi doldu' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Bugün gelecek' })).toBeOnTheScreen();
  expect(within(await box('104')).getByText('⚠ Dün gelmedi')).toBeOnTheScreen();
  expect(within(await box('106')).getByText('⚠ 3 Ara gelmedi')).toBeOnTheScreen();
  expect(within(await box('105')).getByText(/^Geliş 20 Ara/)).toBeOnTheScreen();
  // The expired option is not a guest of today.
  expect(tab(/^Gelecek, 3$/)).toBeOnTheScreen();
  // An option for a later day cannot arrive: only the detail.
  await openBox('105');
  expect(screen.getByLabelText(action('Detay', '105', 'Süresi Dolan'))).toBeOnTheScreen();
  expect(screen.queryByLabelText(action('Geldi', '105', 'Süresi Dolan'))).toBeNull();
});

test('an expired option that arrives today is shown once, among the arrivals', async () => {
  const stay = item('S8', '105', 'Süresi Dolan', { status: 'OPTION', optionExpiresAt: '2026-12-04T10:00:00Z' });
  data.arrivals = [stay];
  data.attention.expiredOptions = [stay];
  await render(wrap(<Today />));
  expect(within(await box('105')).getByText('⚠ Süresi doldu')).toBeOnTheScreen();
  expect(screen.getAllByText('Süresi Dolan')).toHaveLength(1);
  expect(screen.queryByText('⚠ Opsiyon süresi doldu')).toBeNull();
});

test('a tap opens the actions under the box, another box takes them over, a second tap closes them', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli', { guestPhone: '+905321112233' }), item('S2', '102', 'Ayşe Fatma')];
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(wrap(<Today />));
  expect((await box('101')).props.accessibilityState).toMatchObject({ expanded: false });
  expect(screen.queryByTestId('box-actions')).toBeNull();
  await openBox('101');
  expect((await box('101')).props.accessibilityState).toMatchObject({ expanded: true });
  const titles = () => within(screen.getByTestId('box-actions')).getAllByRole('button').map((b) => b.props.accessibilityLabel.split(',')[0]);
  expect(titles()).toEqual(['Ara', 'WhatsApp', 'Detay', 'Geldi']);
  await fireEvent.press(screen.getByLabelText(action('Ara', '101', 'Ali Veli')));
  expect(openURL).toHaveBeenLastCalledWith('tel:+905321112233');
  await fireEvent.press(screen.getByLabelText(action('WhatsApp', '101', 'Ali Veli')));
  expect(openURL).toHaveBeenLastCalledWith(expect.stringContaining('905321112233'));

  // No phone number: nothing to call.
  await openBox('102');
  expect(titles()).toEqual(['Detay', 'Geldi']);
  await openBox('102');
  expect(screen.queryByTestId('box-actions')).toBeNull();
});

test('arrivals row check-in calls endpoint and refreshes', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli'), item('S2', '102', 'Ayşe Fatma', { status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' })];
  await render(wrap(<Today />));
  // An option that has begun can arrive too.
  await openBox('102');
  expect(screen.getByLabelText(action('Geldi', '102', 'Ayşe Fatma'))).toBeOnTheScreen();
  expect(screen.getByText('Opsiyonlu')).toBeOnTheScreen();
  await openBox('101');
  const button = screen.getByLabelText(action('Geldi', '101', 'Ali Veli'));
  expect(screen.getAllByText('2 kişi, 3 gece')).toHaveLength(2);

  data.arrivals = [item('S2', '102', 'Ayşe Fatma', { status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' })];
  await fireEvent.press(button);

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(CHECK_IN, {
      params: { path: { pid: 'p-1' } },
      body: { stayIds: ['S1'] },
    }),
  );
  await waitFor(() => expect(todayGets().length).toBeGreaterThanOrEqual(2));
  await waitFor(() => expect(screen.queryByText('Ali Veli')).toBeNull());
  expect(screen.queryByTestId('box-actions')).toBeNull();
});

test('only the tapped row is locked while its write runs', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli'), item('S2', '102', 'Ayşe Fatma')];
  let finish!: (v: unknown) => void;
  mockPost.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await render(wrap(<Today />));
  await openBox('101');
  await fireEvent.press(screen.getByLabelText(action('Geldi', '101', 'Ali Veli')));
  await waitFor(() => expect(screen.getByLabelText(action('Geldi', '101', 'Ali Veli'))).toBeDisabled());
  await openBox('102');
  expect(screen.getByLabelText(action('Geldi', '102', 'Ayşe Fatma'))).toBeEnabled();
  await act(async () => finish(ok([])));
  await openBox('101');
  await waitFor(() => expect(screen.getByLabelText(action('Geldi', '101', 'Ali Veli'))).toBeEnabled());
});

test('a refused check-in shows the error, unlocks the row', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  mockPost.mockResolvedValue({ error: { code: 'INVALID_TRANSITION' }, response: { ok: false, status: 409 } });
  await render(wrap(<Today />));
  await openBox('101');
  await fireEvent.press(screen.getByLabelText(action('Geldi', '101', 'Ali Veli')));
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(screen.getByLabelText(action('Geldi', '101', 'Ali Veli'))).toBeEnabled();
});

test('unpaid departures first with payment button', async () => {
  data.departuresTomorrow = [
    item('S3', '201', 'Ödenmiş Kişi', { paymentReceived: true }),
    item('S4', '202', 'Ödemeyen Kişi', { paymentReceived: false }),
  ];
  await render(wrap(<Today />));
  await openDepartures();
  await box('202');

  const rooms = screen.getAllByLabelText(/^Oda 20\d, /).map((n) => n.props.accessibilityLabel.slice(0, 7));
  expect(rooms).toEqual(['Oda 202', 'Oda 201']);
  // Payment state is symbol + text, never colour alone.
  expect(screen.getAllByText('₺ Ödenmedi')).toHaveLength(1);
  expect(screen.getAllByText('✓ Ödendi')).toHaveLength(1);
  await openBox('201');
  expect(screen.queryByLabelText(action('Ödeme al', '201', 'Ödenmiş Kişi'))).toBeNull();

  await openBox('202');
  await fireEvent.press(screen.getByLabelText(action('Ödeme al', '202', 'Ödemeyen Kişi')));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/stays/{sid}/payment', {
      params: { path: { pid: 'p-1', sid: 'S4' } },
      body: { received: true },
    }),
  );
});

test('departures: checked-in guest has the payment action, no Geldi', async () => {
  data.departuresTomorrow = [
    item('S3', '201', 'Ödemeyen Kişi', { status: 'CHECKED_IN', paymentReceived: false }),
    item('S4', '202', 'Ödeyen Kişi', { status: 'CHECKED_IN', paymentReceived: true }),
  ];
  await render(wrap(<Today />));
  await openDepartures();
  expect(within(await box('201')).getByText('₺ Ödenmedi')).toBeOnTheScreen();
  expect(within(await box('201')).getByText('Çıkış yarın')).toBeOnTheScreen();
  expect(within(await box('202')).getByText('✓ Ödendi')).toBeOnTheScreen();
  await openBox('201');
  expect(screen.getByLabelText(action('Ödeme al', '201', 'Ödemeyen Kişi'))).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Geldi,/)).toBeNull();
  await openBox('202');
  expect(screen.queryByLabelText(/^(Ödeme al|Geldi),/)).toBeNull();
});

test('departures: not checked in keeps the warning and Geldi next to the payment state', async () => {
  data.departuresTomorrow = [item('S3', '201', 'Gelmemiş Kişi', { paymentReceived: true })];
  await render(wrap(<Today />));
  await openDepartures();
  await openBox('201');
  expect(screen.getByText('⚠ Geldi işaretlenmedi')).toBeOnTheScreen();
  expect(screen.getByLabelText(action('Geldi', '201', 'Gelmemiş Kişi'))).toBeOnTheScreen();
  expect(screen.getByText('✓ Ödendi')).toBeOnTheScreen();
});

test('defaults to Gelecek and switches to Yarın çıkacak', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  await render(wrap(<Today />));
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(tab(/^Gelecek/).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.queryByText('Çıkan Kişi')).toBeNull();

  await openDepartures();
  expect(tab(/^Yarın çıkacak/).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByText('Çıkan Kişi')).toBeOnTheScreen();
  expect(screen.queryByText('Ali Veli')).toBeNull();
});

test('section=departures opens Yarın çıkacak and a later param change switches again', async () => {
  mockParams = { section: 'departures' };
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  const view = await render(wrap(<Today />));
  expect(await screen.findByText('Çıkan Kişi')).toBeOnTheScreen();
  expect(tab(/^Yarın çıkacak/).props.accessibilityState).toMatchObject({ selected: true });

  mockParams = { section: 'arrivals' };
  await view.rerender(wrap(<Today />));
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(tab(/^Gelecek/).props.accessibilityState).toMatchObject({ selected: true });
});

test('a repeated notification tap with the same section re-forces the segment after a manual switch', async () => {
  mockParams = { section: 'departures', n: '1' };
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  const view = await render(wrap(<Today />));
  expect(await screen.findByText('Çıkan Kişi')).toBeOnTheScreen();

  await fireEvent.press(tab(/^Gelecek/));
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();

  mockParams = { section: 'departures', n: '2' };
  await view.rerender(wrap(<Today />));
  expect(await screen.findByText('Çıkan Kişi')).toBeOnTheScreen();
  expect(tab(/^Yarın çıkacak/).props.accessibilityState).toMatchObject({ selected: true });
});

test('departures: unmarked CONFIRMED or OPTION shows the warning and Geldi, payment stays', async () => {
  data.departuresTomorrow = [
    item('S3', '201', 'Gelmemiş Kişi', { paymentReceived: false }),
    item('S5', '203', 'Opsiyonlu Kişi', { status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' }),
    item('S6', '204', 'Gelmiş Kişi', { status: 'CHECKED_IN' }),
  ];
  await render(wrap(<Today />));
  await openDepartures();
  await openBox('203');
  expect(screen.getAllByText('⚠ Geldi işaretlenmedi')).toHaveLength(2);
  expect(screen.getByLabelText(action('Geldi', '203', 'Opsiyonlu Kişi'))).toBeOnTheScreen();
  await openBox('204');
  expect(screen.queryByLabelText(/^Geldi,/)).toBeNull();
  await openBox('201');
  expect(screen.getByLabelText(action('Ödeme al', '201', 'Gelmemiş Kişi'))).toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText(action('Geldi', '201', 'Gelmemiş Kişi')));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(CHECK_IN, { params: { path: { pid: 'p-1' } }, body: { stayIds: ['S3'] } }),
  );
});

test('mixed CONFIRMED and OPTION rooms of one booking open the sheet with both', async () => {
  data.arrivals = [
    item('S1', '101', 'Ali Veli', { bookingId: 'B-1' }),
    item('S2', '102', 'Ali Veli', { bookingId: 'B-1', status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' }),
  ];
  await render(wrap(<Today />));
  await openBox('101');
  await fireEvent.press(screen.getByLabelText(action('Geldi', '101', 'Ali Veli')));
  expect(await screen.findByText('Hangi odalar geldi?')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(CHECK_IN, { params: { path: { pid: 'p-1' } }, body: { stayIds: ['S1', 'S2'] } }),
  );
});

test('two rooms of one booking arriving today: Geldi opens the sheet and posts the picked rooms', async () => {
  data.arrivals = [
    item('S1', '101', 'Ali Veli', { bookingId: 'B-1', checkIn: '2026-12-05' }),
    item('S2', '102', 'Ali Veli', { bookingId: 'B-1', checkIn: '2026-12-05' }),
    item('S7', '103', 'Başka Kişi', { bookingId: 'B-2' }),
  ];
  await render(wrap(<Today />));
  await openBox('101');
  await fireEvent.press(screen.getByLabelText(action('Geldi', '101', 'Ali Veli')));
  expect(mockPost).not.toHaveBeenCalled();
  expect(await screen.findByText('Hangi odalar geldi?')).toBeOnTheScreen();
  // Both rooms start ticked; untick the other one.
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Oda 102' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(CHECK_IN, { params: { path: { pid: 'p-1' } }, body: { stayIds: ['S1'] } }),
  );
});

test('viewerSeesNoTodayButtons', async () => {
  mockEdit = false;
  data.arrivals = [item('S1', '101', 'Ali Veli', { guestPhone: '+905321112233' })];
  data.departuresTomorrow = [item('S4', '202', 'Ödemeyen Kişi', { paymentReceived: false })];
  await render(wrap(<Today />));
  await openBox('101');
  // Calling and the detail are for everyone.
  expect(screen.getByLabelText(action('Ara', '101', 'Ali Veli'))).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Geldi,/)).toBeNull();
  await openDepartures();
  await openBox('202');
  expect(screen.queryByLabelText(/^(Ödeme al|Geldi),/)).toBeNull();
  // Still shows what is open.
  expect(screen.getByText('₺ Ödenmedi')).toBeOnTheScreen();
  expect(screen.getByText('⚠ Geldi işaretlenmedi')).toBeOnTheScreen();
  // Free rooms are only shown.
  await fireEvent.press(tab(/^Boş oda/));
  await fireEvent.press(screen.getByLabelText('Oda 300, 2 kişilik, Bu gece boş'));
  expect(mockPush).not.toHaveBeenCalled();
});

test('Detay opens the stay', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  await openBox('101');
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText(action('Detay', '101', 'Ali Veli')));
  expect(mockPush).toHaveBeenCalledWith('/stays/S1');
});

test('Boş oda lists the rooms free tonight; a tap books one from today', async () => {
  await render(wrap(<Today />));
  await waitFor(() => expect(tab(/^Boş oda, 14$/)).toBeOnTheScreen());
  await fireEvent.press(tab(/^Boş oda/));
  await fireEvent.press(screen.getByLabelText('Oda 303, 2 kişilik, bu gece boş. Yeni rezervasyon için dokunun.'));
  expect(mockPush).toHaveBeenCalledWith('/stays/new?roomId=r3&checkIn=2026-12-05');
});

test('no free room tonight', async () => {
  freeRooms = 0;
  await render(wrap(<Today />));
  await waitFor(() => expect(tab(/^Boş oda, 0$/)).toBeOnTheScreen());
  await fireEvent.press(tab(/^Boş oda/));
  expect(screen.getByText('Bu gece boş oda yok')).toBeOnTheScreen();
});

test('pull to refresh refetches today', async () => {
  await render(wrap(<Today />));
  await screen.findByText('Bugün gelecek misafir yok');
  const scroll = screen.getByTestId('today-scroll');
  await act(async () => {
    scroll.props.refreshControl.props.onRefresh();
  });
  await waitFor(() => expect(todayGets()).toHaveLength(2));
  expect(within(scroll).getByText('Bugün gelecek misafir yok')).toBeOnTheScreen();
});

test('shows loading, then the initial load error with a working retry', async () => {
  let fail = true;
  // The first request stays pending until the test rejects it, so the loading state is observable without timing luck.
  let rejectFirst: (e: Error) => void = () => {};
  const first = new Promise<never>((_, reject) => {
    rejectFirst = reject;
  });
  let firstUsed = false;
  mockGet.mockImplementation(async (path: string) => {
    if (fail) {
      if (!firstUsed) {
        firstUsed = true;
        return first;
      }
      throw new Error('boom');
    }
    if (path === '/api/pensions/{pid}/availability') return ok({ rooms: [] });
    return ok(JSON.parse(JSON.stringify(data)));
  });
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  expect(screen.getByText('Yükleniyor…')).toBeOnTheScreen();
  await act(async () => {
    rejectFirst(new Error('boom'));
  });
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(screen.queryByText('Ali Veli')).toBeNull();
  fail = false;
  await fireEvent.press(screen.getByLabelText('Tekrar dene'));
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a failed refetch shows the error and keeps the stale rows', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  await screen.findByText('Ali Veli');
  mockGet.mockImplementation(async () => {
    throw new Error('boom');
  });
  const scroll = screen.getByTestId('today-scroll');
  await act(async () => {
    scroll.props.refreshControl.props.onRefresh();
  });
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(screen.getByText('Ali Veli')).toBeOnTheScreen();
});

test('header shows the device date while loading, and the title', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 12), advanceTimers: true });
  mockGet.mockImplementation(() => new Promise(() => {}));
  await render(wrap(<Today />));
  expect(await screen.findByText('8 Aralık\nSalı')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Bugün' })).toBeOnTheScreen();
});

test('once loaded, the header shows the pension day the list is for', async () => {
  // The device is a few days off; the server's day (data.date = 5 Aralık) wins.
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 12), advanceTimers: true });
  await render(wrap(<Today />));
  expect(await screen.findByText('5 Aralık\nCumartesi')).toBeOnTheScreen();
  expect(screen.queryByText('8 Aralık\nSalı')).toBeNull();
});

test('the tabs count arrivals with the missed ones, departures and free rooms', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli'), item('S2', '102', 'Ayşe Fatma')];
  data.attention.overdueArrivals = [item('S3', '103', 'Can Er', { checkIn: '2026-12-04' })];
  data.departuresTomorrow = [item('S4', '201', 'Çıkan Kişi')];
  await render(wrap(<Today />));
  await waitFor(() =>
    expect(screen.getAllByRole('tab').map((x) => x.props.accessibilityLabel)).toEqual(['Gelecek, 3', 'Yarın çıkacak, 1', 'Boş oda, 14']),
  );
  expect(screen.getByText('3')).toHaveStyle({ color: light.primary });
  expect(mockGet).toHaveBeenCalledWith('/api/pensions/{pid}/availability', {
    params: { path: { pid: 'p-1' }, query: { checkIn: '2026-12-05', checkOut: '2026-12-06', guests: 1 } },
  });
});

test('a failed availability query shows only in its own tab, with a retry', async () => {
  availabilityFails = true;
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  expect(await box('101')).toBeOnTheScreen();
  await waitFor(() => expect(mockGet.mock.calls.some((c) => c[0] === '/api/pensions/{pid}/availability')).toBe(true));
  expect(screen.queryByRole('alert')).toBeNull();
  await fireEvent.press(tab(/^Boş oda$/));
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  availabilityFails = false;
  await fireEvent.press(screen.getByLabelText('Tekrar dene'));
  expect(await box('300')).toBeOnTheScreen();
});

test('editor sees the new-booking button, viewer does not', async () => {
  const first = await render(wrap(<Today />));
  await first.findByText('Bugün gelecek misafir yok');
  await fireEvent.press(first.getByRole('button', { name: 'Yeni rezervasyon' }));
  expect(mockPush).toHaveBeenCalledWith('/stays/new');
  await first.unmount();

  mockEdit = false;
  const second = await render(wrap(<Today />));
  await second.findByText('Bugün gelecek misafir yok');
  expect(second.queryByRole('button', { name: 'Yeni rezervasyon' })).toBeNull();
});

test('a departing guest who never got Geldi has both actions, Geldi first; the list leaves room for the Fab', async () => {
  data.departuresTomorrow = [item('S3', '201', 'Gelmemiş Kişi', { paymentReceived: false })];
  await render(wrap(<Today />));
  await openDepartures();
  await openBox('201');
  expect(within(screen.getByTestId('box-actions')).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
    action('Detay', '201', 'Gelmemiş Kişi'),
    action('Geldi', '201', 'Gelmemiş Kişi'),
    action('Ödeme al', '201', 'Gelmemiş Kişi'),
  ]);
  expect(StyleSheet.flatten(screen.getByTestId('today-scroll').props.contentContainerStyle).paddingBottom).toBe(FAB_SIZE + space.lg * 2);
});
