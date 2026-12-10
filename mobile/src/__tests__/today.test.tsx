import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import '@/i18n';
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

const openDepartures = () => fireEvent.press(screen.getByRole('tab', { name: 'Çıkacaklar' }));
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
      return ok({ rooms: Array.from({ length: freeRooms }, (_, i) => ({ roomId: `r${i}`, name: `${i}` })) });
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

test('attention section only when there is something', async () => {
  const first = await render(wrap(<Today />));
  expect(await screen.findByText('Bugün gelecek misafir yok')).toBeOnTheScreen();
  expect(screen.queryByText('Dikkat')).toBeNull();
  await openDepartures();
  expect(screen.getByText('Yarın çıkacak misafir yok')).toBeOnTheScreen();
  await first.unmount();

  data.attention.overdueArrivals = [item('S9', '104', 'Gecikmiş Kişi', { checkIn: '2026-12-03' })];
  data.attention.expiredOptions = [item('S8', '105', 'Süresi Dolan', { status: 'OPTION', optionExpiresAt: '2026-12-04T10:00:00Z' })];
  const second = await render(wrap(<Today />));
  expect(await second.findByText('Dikkat')).toBeOnTheScreen();
  expect(second.getByText('Oda 104 · Gecikmiş Kişi')).toBeOnTheScreen();
  expect(second.getByText('Oda 105 · Süresi Dolan')).toBeOnTheScreen();
  // The overdue row has a check-in button, the expired option only opens the detail.
  expect(second.getByLabelText('Geldi, Oda 104, Gecikmiş Kişi')).toBeOnTheScreen();
  expect(second.queryByLabelText('Geldi, Oda 105, Süresi Dolan')).toBeNull();
});

test('arrivals row check-in calls endpoint and refreshes', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli'), item('S2', '102', 'Ayşe Fatma', { status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' })];
  await render(wrap(<Today />));
  const button = await screen.findByLabelText('Geldi, Oda 101, Ali Veli');
  // An option row that has begun has a button too.
  expect(screen.getByLabelText('Geldi, Oda 102, Ayşe Fatma')).toBeOnTheScreen();
  expect(screen.getByLabelText('Opsiyonlu')).toBeOnTheScreen();
  expect(screen.getAllByText('2 kişi · 3 gece')).toHaveLength(2);

  data.arrivals = [item('S2', '102', 'Ayşe Fatma', { status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' })];
  await fireEvent.press(button);

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(CHECK_IN, {
      params: { path: { pid: 'p-1' } },
      body: { stayIds: ['S1'] },
    }),
  );
  await waitFor(() => expect(todayGets().length).toBeGreaterThanOrEqual(2));
  await waitFor(() => expect(screen.queryByText('Oda 101 · Ali Veli')).toBeNull());
});

test('only the tapped row is locked while its write runs', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli'), item('S2', '102', 'Ayşe Fatma')];
  let finish!: (v: unknown) => void;
  mockPost.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await render(wrap(<Today />));
  await fireEvent.press(await screen.findByLabelText('Geldi, Oda 101, Ali Veli'));
  await waitFor(() => expect(screen.getByLabelText('Geldi, Oda 101, Ali Veli')).toBeDisabled());
  expect(screen.getByLabelText('Geldi, Oda 102, Ayşe Fatma')).toBeEnabled();
  await act(async () => finish(ok([])));
  await waitFor(() => expect(screen.getByLabelText('Geldi, Oda 101, Ali Veli')).toBeEnabled());
});

test('a refused check-in shows the error, unlocks the row and offers no undo', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  mockPost.mockResolvedValue({ error: { code: 'INVALID_TRANSITION' }, response: { ok: false, status: 409 } });
  await render(wrap(<Today />));
  await fireEvent.press(await screen.findByLabelText('Geldi, Oda 101, Ali Veli'));
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(screen.getByLabelText('Geldi, Oda 101, Ali Veli')).toBeEnabled();
  expect(screen.queryByText('Geldi olarak işaretlendi.')).toBeNull();
});

test('Geri al after Geldi undoes the check-in', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  await fireEvent.press(await screen.findByLabelText('Geldi, Oda 101, Ali Veli'));
  expect(await screen.findByText('Geldi olarak işaretlendi.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/stays/undo-check-in', {
      params: { path: { pid: 'p-1' } },
      body: { stayIds: ['S1'] },
    }),
  );
  expect(screen.queryByText('Geldi olarak işaretlendi.')).toBeNull();
});

test('unpaid departures first with payment button', async () => {
  data.departuresTomorrow = [
    item('S3', '201', 'Ödenmiş Kişi', { paymentReceived: true }),
    item('S4', '202', 'Ödemeyen Kişi', { paymentReceived: false }),
  ];
  await render(wrap(<Today />));
  await openDepartures();
  await screen.findByText('Oda 202 · Ödemeyen Kişi');

  const titles = screen.getAllByText(/^Oda 20\d · /).map((n) => n.props.children);
  expect(titles).toEqual(['Oda 202 · Ödemeyen Kişi', 'Oda 201 · Ödenmiş Kişi']);
  // Payment state is symbol + text, never colour alone.
  expect(screen.getAllByText('₺ Ödenmedi')).toHaveLength(1);
  expect(screen.getAllByText('✓ Ödendi')).toHaveLength(1);
  expect(screen.queryByLabelText('Ödeme alındı, Oda 201, Ödenmiş Kişi')).toBeNull();

  await fireEvent.press(screen.getByLabelText('Ödeme alındı, Oda 202, Ödemeyen Kişi'));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/stays/{sid}/payment', {
      params: { path: { pid: 'p-1', sid: 'S4' } },
      body: { received: true },
    }),
  );
});

test('departures: checked-in guest shows payment state instead of Geldi', async () => {
  data.departuresTomorrow = [
    item('S3', '201', 'Ödemeyen Kişi', { status: 'CHECKED_IN', paymentReceived: false }),
    item('S4', '202', 'Ödeyen Kişi', { status: 'CHECKED_IN', paymentReceived: true }),
  ];
  await render(wrap(<Today />));
  await openDepartures();
  await screen.findByText('Oda 201 · Ödemeyen Kişi');
  expect(screen.queryByLabelText('Geldi')).toBeNull();
  expect(screen.queryByText('Geldi')).toBeNull();
  expect(screen.getAllByText('₺ Ödenmedi')).toHaveLength(1);
  expect(screen.getAllByText('✓ Ödendi')).toHaveLength(1);
  expect(screen.getByLabelText('Ödeme alındı, Oda 201, Ödemeyen Kişi')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Ödeme alındı, Oda 202, Ödeyen Kişi')).toBeNull();
  expect(screen.queryByLabelText(/^Geldi,/)).toBeNull();
});

test('departures: not checked in keeps the warning and Geldi next to the payment state', async () => {
  data.departuresTomorrow = [item('S3', '201', 'Gelmemiş Kişi', { paymentReceived: true })];
  await render(wrap(<Today />));
  await openDepartures();
  await screen.findByText('Oda 201 · Gelmemiş Kişi');
  expect(screen.getByText('⚠ Geldi olarak işaretlenmemiş')).toBeOnTheScreen();
  expect(screen.getByLabelText('Geldi, Oda 201, Gelmemiş Kişi')).toBeOnTheScreen();
  expect(screen.getByText('✓ Ödendi')).toBeOnTheScreen();
});

test('defaults to Gelecekler and switches to Çıkacaklar', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  await render(wrap(<Today />));
  expect(await screen.findByText('Oda 101 · Ali Veli')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Gelecekler' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.queryByText('Oda 201 · Çıkan Kişi')).toBeNull();

  await openDepartures();
  expect(screen.getByRole('tab', { name: 'Çıkacaklar' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByText('Oda 201 · Çıkan Kişi')).toBeOnTheScreen();
  expect(screen.queryByText('Oda 101 · Ali Veli')).toBeNull();
});

test('section=departures opens Çıkacaklar and a later param change switches again', async () => {
  mockParams = { section: 'departures' };
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  const view = await render(wrap(<Today />));
  expect(await screen.findByText('Oda 201 · Çıkan Kişi')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Çıkacaklar' }).props.accessibilityState).toMatchObject({ selected: true });

  mockParams = { section: 'arrivals' };
  await view.rerender(wrap(<Today />));
  expect(await screen.findByText('Oda 101 · Ali Veli')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Gelecekler' }).props.accessibilityState).toMatchObject({ selected: true });
});

test('a repeated notification tap with the same section re-forces the segment after a manual switch', async () => {
  mockParams = { section: 'departures', n: '1' };
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  const view = await render(wrap(<Today />));
  expect(await screen.findByText('Oda 201 · Çıkan Kişi')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('tab', { name: 'Gelecekler' }));
  expect(await screen.findByText('Oda 101 · Ali Veli')).toBeOnTheScreen();

  mockParams = { section: 'departures', n: '2' };
  await view.rerender(wrap(<Today />));
  expect(await screen.findByText('Oda 201 · Çıkan Kişi')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Çıkacaklar' }).props.accessibilityState).toMatchObject({ selected: true });
});

test('departures: unmarked CONFIRMED or OPTION shows the warning and Geldi, payment stays', async () => {
  data.departuresTomorrow = [
    item('S3', '201', 'Gelmemiş Kişi', { paymentReceived: false }),
    item('S5', '203', 'Opsiyonlu Kişi', { status: 'OPTION', optionExpiresAt: '2099-12-06T10:00:00Z' }),
    item('S6', '204', 'Gelmiş Kişi', { status: 'CHECKED_IN' }),
  ];
  await render(wrap(<Today />));
  await openDepartures();
  await screen.findByText('Oda 201 · Gelmemiş Kişi');
  expect(screen.getAllByText('⚠ Geldi olarak işaretlenmemiş')).toHaveLength(2);
  expect(screen.getByLabelText('Geldi, Oda 203, Opsiyonlu Kişi')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Geldi, Oda 204, Gelmiş Kişi')).toBeNull();
  expect(screen.getByLabelText('Ödeme alındı, Oda 201, Gelmemiş Kişi')).toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText('Geldi, Oda 201, Gelmemiş Kişi'));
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
  await fireEvent.press(await screen.findByLabelText('Geldi, Oda 101, Ali Veli'));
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
  await fireEvent.press(await screen.findByLabelText('Geldi, Oda 101, Ali Veli'));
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
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S4', '202', 'Ödemeyen Kişi', { paymentReceived: false })];
  data.attention.overdueArrivals = [item('S9', '104', 'Gecikmiş Kişi', { checkIn: '2026-12-03' })];
  await render(wrap(<Today />));
  await screen.findByText('Oda 101 · Ali Veli');
  expect(screen.getByText('Oda 104 · Gecikmiş Kişi')).toBeOnTheScreen();
  await openDepartures();
  expect(screen.queryByText('Geldi')).toBeNull();
  expect(screen.queryByText('Ödeme alındı')).toBeNull();
  expect(screen.queryByLabelText(/^Geldi,/)).toBeNull();
  expect(screen.queryByLabelText(/^Ödeme alındı,/)).toBeNull();
  // Still shows the unpaid marker and the rows.
  expect(screen.getByText('₺ Ödenmedi')).toBeOnTheScreen();
  // The warning is information, so a viewer sees it too (just no button).
  expect(screen.getByText('⚠ Geldi olarak işaretlenmemiş')).toBeOnTheScreen();
});

test('row tap opens the stay', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  await fireEvent.press(await screen.findByText('Oda 101 · Ali Veli'));
  expect(mockPush).toHaveBeenCalledWith('/stays/S1');
});

test('pull to refresh refetches today', async () => {
  await render(wrap(<Today />));
  await screen.findByText('Bugün gelecek misafir yok');
  const scroll = screen.getByTestId('today-scroll');
  await act(async () => {
    scroll.props.refreshControl.props.onRefresh();
  });
  await waitFor(() => expect(todayGets()).toHaveLength(2));
  expect(within(scroll).getByText('Bugün gelecekler')).toBeOnTheScreen();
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
  expect(screen.queryByText('Oda 101 · Ali Veli')).toBeNull();
  fail = false;
  await fireEvent.press(screen.getByLabelText('Tekrar dene'));
  expect(await screen.findByText('Oda 101 · Ali Veli')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a failed refetch shows the error and keeps the stale rows', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  await screen.findByText('Oda 101 · Ali Veli');
  mockGet.mockImplementation(async () => {
    throw new Error('boom');
  });
  const scroll = screen.getByTestId('today-scroll');
  await act(async () => {
    scroll.props.refreshControl.props.onRefresh();
  });
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  expect(screen.getByText('Oda 101 · Ali Veli')).toBeOnTheScreen();
});

test('header shows the device date overline while loading, and the title', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 12), advanceTimers: true });
  mockGet.mockImplementation(() => new Promise(() => {}));
  await render(wrap(<Today />));
  expect(await screen.findByText('Salı · 8 Aralık')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Bugün' })).toBeOnTheScreen();
});

test('once loaded, the overline shows the pension day the list is for', async () => {
  // The device is a few days off; the server's day (data.date = 5 Aralık) wins.
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 12), advanceTimers: true });
  await render(wrap(<Today />));
  expect(await screen.findByText('Cumartesi · 5 Aralık')).toBeOnTheScreen();
  expect(screen.queryByText('Salı · 8 Aralık')).toBeNull();
});

test('summary shows arrivals, departures and free rooms', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli'), item('S2', '102', 'Ayşe Fatma'), item('S3', '103', 'Can Er')];
  data.departuresTomorrow = [item('S4', '201', 'Çıkan Kişi')];
  await render(wrap(<Today />));
  expect(await screen.findByText('gelecek')).toBeOnTheScreen();
  expect(screen.getByText('çıkacak')).toBeOnTheScreen();
  expect(await screen.findByText('boş oda')).toBeOnTheScreen();
  expect(screen.getByText('3')).toBeOnTheScreen();
  expect(screen.getByText('1')).toBeOnTheScreen();
  expect(screen.getByText('14')).toBeOnTheScreen();
  expect(mockGet).toHaveBeenCalledWith('/api/pensions/{pid}/availability', {
    params: { path: { pid: 'p-1' }, query: { checkIn: '2026-12-05', checkOut: '2026-12-06', guests: 1 } },
  });
});

test('a failed availability query hides only the free-room box', async () => {
  availabilityFails = true;
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  expect(await screen.findByText('Oda 101 · Ali Veli')).toBeOnTheScreen();
  expect(screen.getByText('gelecek')).toBeOnTheScreen();
  await waitFor(() => expect(mockGet.mock.calls.some((c) => c[0] === '/api/pensions/{pid}/availability')).toBe(true));
  expect(screen.queryByText('boş oda')).toBeNull();
});

test('segment labels carry no counts and rows show the guest initials', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  await render(wrap(<Today />));
  await screen.findByText('Oda 101 · Ali Veli');
  expect(screen.getByText('Gelecekler')).toBeOnTheScreen();
  expect(screen.getByText('Çıkacaklar')).toBeOnTheScreen();
  // The avatar is decorative (hidden from accessibility); the guest name stays in the row text.
  expect(screen.getByText('AV', { includeHiddenElements: true })).toBeOnTheScreen();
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

test('the gelecek and çıkacak tiles are buttons that set the segment; boş oda is plain', async () => {
  data.arrivals = [item('S1', '101', 'Ali Veli')];
  data.departuresTomorrow = [item('S3', '201', 'Çıkan Kişi', { status: 'CHECKED_IN' })];
  await render(wrap(<Today />));
  await screen.findByText('Oda 101 · Ali Veli');
  await fireEvent.press(screen.getByRole('button', { name: /çıkacak/ }));
  expect(await screen.findByText('Oda 201 · Çıkan Kişi')).toBeOnTheScreen();
  expect(screen.queryByText('Oda 101 · Ali Veli')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /gelecek/ }));
  expect(await screen.findByText('Oda 101 · Ali Veli')).toBeOnTheScreen();
  await screen.findByText('boş oda');
  expect(screen.queryByRole('button', { name: /boş oda/ })).toBeNull();
});

test('a card with two buttons puts them in one row, each flex 1; the list leaves room for the Fab', async () => {
  data.departuresTomorrow = [item('S3', '201', 'Gelmemiş Kişi', { paymentReceived: false })];
  await render(wrap(<Today />));
  await openDepartures();
  const geldi = await screen.findByLabelText('Geldi, Oda 201, Gelmemiş Kişi');
  const odeme = screen.getByLabelText('Ödeme alındı, Oda 201, Gelmemiş Kişi');
  // The nearest ancestor with flex 1 is the button's cell; both cells share one row container.
  const cell = (node: typeof geldi) => {
    let n = node.parent;
    while (n && StyleSheet.flatten(n.props.style)?.flex !== 1) n = n.parent;
    return n;
  };
  expect(cell(geldi)).not.toBeNull();
  expect(cell(geldi)?.parent).toBe(cell(odeme)?.parent);
  expect(StyleSheet.flatten(cell(geldi)?.parent?.props.style).flexDirection).toBe('row');
  expect(StyleSheet.flatten(screen.getByTestId('today-scroll').props.contentContainerStyle).paddingBottom).toBe(FAB_SIZE + space.lg * 2);
});
