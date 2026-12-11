import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { networkError } from '@/api/errors';
import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { light } from '@/theme/colors';
import { addDays, todayIn, zonedDateTimeToIso } from '@/stays/dates';

import NewStay from '../../app/(app)/stays/new';

const mockPush = jest.fn();
const mockDismiss = jest.fn();
const mockBack = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
let mockParams: Record<string, string> = {};
let mockPicked: Record<string, string> = {};

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: true, manage: true }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: mockPush, back: mockBack, dismiss: mockDismiss }),
  useLocalSearchParams: () => mockParams,
  // The header is drawn by the navigator; here the form's header-left (the back arrow) is rendered in place.
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
  },
}));
// The native picker is replaced by a button that "picks" mockPicked[label].
jest.mock('@/ui/DateField', () => ({
  DateField: ({ label, value, onChange }: { label: string; value: string; onChange: (d: string) => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onChange(mockPicked[label])}>
        <Text>{`${label}=${value}`}</Text>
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
const today = () => todayIn(TZ);
const guests = (room: string) => screen.getByLabelText(`Oda ${room} kişi sayısı`);
const expectGuests = (room: string, n: number) => expect(guests(room)).toHaveAccessibilityValue({ text: `${n} kişi` });
async function findGuests(room: string, n: number) {
  await screen.findByLabelText(`Oda ${room} kişi sayısı`);
  expectGuests(room, n);
}
const more = (room: string) => within(guests(room)).getByRole('button', { name: 'Artır' });
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const conflict = (body: unknown) => ({ error: body, response: { ok: false, status: 409 } });
const structure = {
  groups: [
    {
      id: 'g-1',
      name: 'Ana',
      isDefault: true,
      sortOrder: 0,
      rooms: [
        { id: 'r-1', name: '101', beds: 3, groupId: 'g-1', sortOrder: 0 },
        { id: 'r-2', name: '102', beds: 2, groupId: 'g-1', sortOrder: 1 },
      ],
    },
    { id: 'g-2', name: 'Bahçe', isDefault: false, sortOrder: 1, rooms: [{ id: 'r-3', name: '201', beds: 4, groupId: 'g-2', sortOrder: 0 }] },
  ],
};
const allFree = [
  { roomId: 'r-1', name: '101', beds: 3, groupId: 'g-1' },
  { roomId: 'r-2', name: '102', beds: 2, groupId: 'g-1' },
  { roomId: 'r-3', name: '201', beds: 4, groupId: 'g-2' },
];
const created = {
  bookingId: 'B1',
  guestId: 'G1',
  stays: [
    { id: 'S1', bookingId: 'B1', roomId: 'r-1', checkIn: '2026-12-10', checkOut: '2026-12-11', guestCount: 2, status: 'CONFIRMED', paymentReceived: false, depositReceived: false },
    { id: 'S2', bookingId: 'B1', roomId: 'r-3', checkIn: '2026-12-10', checkOut: '2026-12-11', guestCount: 1, status: 'CONFIRMED', paymentReceived: false, depositReceived: false },
  ],
  overriddenStayIds: [],
};

let depositTracking: boolean;
let freeRooms: typeof allFree;
let optionRoomIds: string[];
let lookupResult: () => unknown;
let bookingResults: (() => unknown)[];
let client: QueryClient;

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

function bookingCalls() {
  return mockPost.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/bookings');
}
function lookupCalls() {
  return mockPost.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/guests/lookup');
}

const without = (...ids: string[]) => allFree.filter((r) => !ids.includes(r.roomId));

async function fillContact(phone = '0532 111 22 33', name = 'Ali Veli') {
  await fireEvent.changeText(screen.getByLabelText('Telefon'), phone);
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), name);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockPicked = {};
  depositTracking = false;
  freeRooms = allFree;
  optionRoomIds = [];
  lookupResult = () => ok({ guest: null });
  bookingResults = [];
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') {
      return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ, depositTracking, countryCode: 'TR', morningTime: '08:00', eveningTime: '20:00', myRole: 'OWNER' });
    }
    if (path === '/api/pensions/{pid}/structure') return ok(structure);
    if (path === '/api/pensions/{pid}/availability') return ok({ nights: 1, rooms: freeRooms, optionRoomIds });
    throw new Error(`unexpected GET ${path}`);
  });
  mockPost.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}/guests/lookup') return lookupResult();
    if (path === '/api/pensions/{pid}/bookings') return (bookingResults.shift() ?? (() => ok(created)))();
    throw new Error(`unexpected POST ${path}`);
  });
});

afterEach(() => {
  client?.clear();
  jest.useRealTimers();
});

test('known phone fills name and note and shows visits', async () => {
  lookupResult = () => ok({ guest: { id: 'G1', name: 'Fatma Yılmaz', phone: '+905321112233', note: 'Konyalı', visitCount: 2 } });
  await render(wrap(<NewStay />));
  const phone = await screen.findByLabelText('Telefon');
  await fireEvent.changeText(phone, '0532 111 22 33');
  await fireEvent(phone, 'blur');

  expect(await screen.findByText('2 kez geldi')).toBeOnTheScreen();
  expect(lookupCalls()).toHaveLength(1);
  expect(lookupCalls()[0][1]).toEqual({ params: { path: { pid: 'p-1' } }, body: { phone: '0532 111 22 33' } });
  expect(screen.getByLabelText('Misafir adı')).toHaveDisplayValue('Fatma Yılmaz');
  expect(screen.getByLabelText('Not')).toHaveDisplayValue('Konyalı');
});

test('ten digits look the phone up after a short pause', async () => {
  jest.useFakeTimers();
  lookupResult = () => ok({ guest: { id: 'G1', name: 'Fatma Yılmaz', note: null, visitCount: 1 } });
  await render(wrap(<NewStay />));
  const phone = await screen.findByLabelText('Telefon');
  await fireEvent.changeText(phone, '053211122');
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(lookupCalls()).toHaveLength(0);
  await fireEvent.changeText(phone, '05321112233');
  await act(async () => {
    jest.advanceTimersByTime(399);
  });
  expect(lookupCalls()).toHaveLength(0);
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(await screen.findByText('1 kez geldi')).toBeOnTheScreen();
  expect(lookupCalls()).toHaveLength(1);
});

test('known phone does not overwrite typed name', async () => {
  lookupResult = () => ok({ guest: { id: 'G1', name: 'Fatma Yılmaz', note: 'Konyalı', visitCount: 3 } });
  await render(wrap(<NewStay />));
  await screen.findByLabelText('Telefon');
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ayşe Kaya');
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 111 22 33');
  await fireEvent(screen.getByLabelText('Telefon'), 'blur');

  expect(await screen.findByText('3 kez geldi')).toBeOnTheScreen();
  expect(screen.getByLabelText('Misafir adı')).toHaveDisplayValue('Ayşe Kaya');
  // The empty note is still filled.
  expect(screen.getByLabelText('Not')).toHaveDisplayValue('Konyalı');
});

test('prefilled from table cell', async () => {
  const day = addDays(today(), 5);
  mockParams = { roomId: 'r-3', checkIn: day };
  await render(wrap(<NewStay />));

  expect(await screen.findByText(`Geliş=${day}`)).toBeOnTheScreen();
  expect(screen.getByText(`Çıkış=${addDays(day, 1)}`)).toBeOnTheScreen();
  expectGuests('201', 2);
  expect(screen.queryByLabelText('Oda 101 kişi sayısı')).toBeNull();

  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  const body = bookingCalls()[0][1].body;
  expect(body.checkIn).toBe(day);
  expect(body.checkOut).toBe(addDays(day, 1));
  expect(body.rooms).toEqual([{ roomId: 'r-3', guestCount: 2 }]);
});

test('missing dates default to today and tomorrow', async () => {
  await render(wrap(<NewStay />));
  expect(await screen.findByText(`Geliş=${today()}`)).toBeOnTheScreen();
  expect(screen.getByText(`Çıkış=${addDays(today(), 1)}`)).toBeOnTheScreen();
  // No room yet: nothing can be saved.
  await fillContact();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
});

test('prefilled from search with several rooms', async () => {
  const checkIn = addDays(today(), 2);
  const checkOut = addDays(today(), 5);
  mockParams = { checkIn, checkOut, rooms: 'r-1,r-3', guests: '5' };
  await render(wrap(<NewStay />));

  expect(await screen.findByText(`Geliş=${checkIn}`)).toBeOnTheScreen();
  expect(screen.getByText(`Çıkış=${checkOut}`)).toBeOnTheScreen();
  expect(screen.getByText('3 gece')).toBeOnTheScreen();
  // 5 guests spread over the picked rooms, filling beds in order.
  expectGuests('101', 3);
  // Only the first card is open; the other is one summary line.
  expect(screen.getByRole('button', { name: 'Oda 201 · 2 kişi · 3 gece' })).toBeOnTheScreen();

  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.rooms).toEqual([
    { roomId: 'r-1', guestCount: 3 },
    { roomId: 'r-3', guestCount: 2 },
  ]);
});

test('add room offers only rooms not picked, remove takes it out', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);

  await fireEvent.press(screen.getByRole('button', { name: 'Oda ekle' }));
  expect(screen.queryByRole('button', { name: 'Oda 101 (3 kişilik)' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 (2 kişilik)' }));
  expectGuests('102', 2);

  await fireEvent.press(screen.getByRole('button', { name: 'Oda ekle' }));
  expect(screen.queryByRole('button', { name: 'Oda 102 (2 kişilik)' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Oda 201 (4 kişilik)' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 · 2 kişi · 1 gece' }));
  // The remove action is the close icon button, not a text button.
  expect(screen.queryByText('Kaldır')).toBeNull();
  // The room the booking was started from stays; the added one can be taken out.
  expect(screen.queryByRole('button', { name: 'Oda 101 kaldır' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 1 gece' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 kaldır' }));
  expect(screen.queryByLabelText('Oda 102 kişi sayısı')).toBeNull();
  expectGuests('101', 2);
});

test('a booking started without a room can drop any picked room', async () => {
  mockParams = {};
  await render(wrap(<NewStay />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Oda ekle' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 (3 kişilik)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 kaldır' }));
  expect(screen.queryByLabelText('Oda 101 kişi sayısı')).toBeNull();
});

test('a room booked by someone else meanwhile: the window names it, Tamam drops it and opens the boxes', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { checkIn, checkOut: addDays(checkIn, 2), rooms: 'r-1,r-2' };
  bookingResults = [
    () => {
      freeRooms = without('r-2');
      return conflict({
        code: 'STAY_CONFLICT',
        conflicts: [{ roomId: 'r-2', roomName: '102', stayId: 'X1', guestName: 'Fatma Yılmaz', checkIn, checkOut: addDays(checkIn, 1), status: 'CONFIRMED' }],
        freeRooms: [{ roomId: 'r-3', name: '201', beds: 4, groupId: 'g-2' }],
      });
    },
  ];
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.changeText(screen.getByLabelText('Not'), 'Konyalı');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText('Oda 102 bu tarihlerde dolu')).toBeOnTheScreen();
  const dialog = screen.getByTestId('dialog');
  expect(within(dialog).getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByText(/Boş odalar/)).toBeNull();
  await fireEvent.press(within(dialog).getByRole('button', { name: 'Tamam' }));

  await waitFor(() => expect(screen.queryByTestId('room-card-r-2')).toBeNull());
  expect(screen.queryByTestId('dialog')).toBeNull();
  expect(screen.getByTestId('room-card-r-1')).toBeOnTheScreen();
  expect(await screen.findByRole('button', { name: 'Oda 102 (2 kişilik), Dolu' })).toBeDisabled();
  // Everything typed is still there, and nothing was saved.
  expect(screen.getByLabelText('Misafir adı')).toHaveDisplayValue('Ali Veli');
  expect(screen.getByLabelText('Not')).toHaveDisplayValue('Konyalı');
  expect(mockPush).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Oda 201 (4 kişilik)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(2));
  expect(bookingCalls()[1][1].body.rooms.map((r: { roomId: string }) => r.roomId)).toEqual(['r-1', 'r-3']);
});

test('changing the dates to ones where the picked room is taken opens the window', async () => {
  const day = addDays(today(), 1);
  mockParams = { roomId: 'r-1', checkIn: day };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await waitFor(() => expect(mockGet.mock.calls.some((c) => c[0] === '/api/pensions/{pid}/availability')).toBe(true));
  expect(screen.queryByTestId('dialog')).toBeNull();

  freeRooms = without('r-1');
  await fireEvent.press(screen.getByRole('button', { name: '3 gece' }));
  expect(await screen.findByText('Oda 101 bu tarihlerde dolu')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() => expect(screen.queryByTestId('room-card-r-1')).toBeNull());
  expect(screen.getByRole('button', { name: 'Oda 102 (2 kişilik)' })).toBeEnabled();
  expect(screen.queryByTestId('dialog')).toBeNull();
});

test('a room taken on its own dates opens the window too', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { checkIn, checkOut: addDays(checkIn, 3), rooms: 'r-1,r-2' };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 3 gece' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' }));
  freeRooms = without('r-2');
  await fireEvent.press(within(screen.getByLabelText('Oda 102 tarihleri')).getByRole('button', { name: '5 gece' }));
  expect(await screen.findByText('Oda 102 bu tarihlerde dolu')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() => expect(screen.queryByTestId('room-card-r-2')).toBeNull());
  expect(screen.getByTestId('room-card-r-1')).toBeOnTheScreen();
});

test('room boxes: a taken room is dimmed and cannot be picked, an option room can', async () => {
  mockParams = { checkIn: addDays(today(), 1) };
  freeRooms = without('r-1', 'r-2');
  optionRoomIds = ['r-2'];
  await render(wrap(<NewStay />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Oda ekle' }));
  const taken = await screen.findByRole('button', { name: 'Oda 101 (3 kişilik), Dolu' });
  expect(taken).toBeDisabled();
  expect(StyleSheet.flatten(taken.props.style).opacity).toBeLessThan(1);
  await fireEvent.press(taken);
  expect(screen.queryByTestId('room-card-r-1')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 (2 kişilik), Opsiyonlu' }));
  expect(screen.getByTestId('room-card-r-2')).toBeOnTheScreen();
  expect(screen.queryByTestId('dialog')).toBeNull();
});

test('over beds shows warning but still saves', async () => {
  mockParams = { roomId: 'r-2', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('102', 2);
  expect(screen.queryByText(/yataklı, 3 kişi/)).toBeNull();

  await fireEvent.press(more('102'));
  expect(screen.getByText('Oda 102 (2 kişilik), 3 kişi girildi.')).toBeOnTheScreen();

  await fillContact();
  const save = screen.getByRole('button', { name: 'Kaydet' });
  expect(save).toBeEnabled();
  await fireEvent.press(save);
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.rooms).toEqual([{ roomId: 'r-2', guestCount: 3 }]);
});

test('nothing counts as taken while the availability answer is missing', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  const answer = mockGet.getMockImplementation()!;
  mockGet.mockImplementation((path: string) => (path === '/api/pensions/{pid}/availability' ? new Promise(() => {}) : answer(path)));
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  expect(screen.queryByTestId('dialog')).toBeNull();
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
});

test('option held asks and resends with override', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  bookingResults = [
    () =>
      conflict({
        code: 'OPTION_HELD',
        options: [{ roomId: 'r-1', roomName: '101', stayId: 'O1', guestName: 'Mustafa Uçar', optionExpiresAt: '2026-12-06T15:00:00Z' }],
      }),
    () => ok(created),
  ];
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText('Bu oda Mustafa Uçar için opsiyonlu (bitiş: 6 Ara 18:00).')).toBeOnTheScreen();
  expect(screen.getByText('Yine de kaydedersen opsiyon iptal olur.')).toBeOnTheScreen();
  // The notice sits in the form; the bar holds only its buttons.
  const bar = screen.getByTestId('action-bar');
  expect(within(bar).queryByText(/Mustafa Uçar/)).toBeNull();
  expect(within(bar).getByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();
  // Every bar button spans the bar.
  for (const b of within(bar).getAllByRole('button')) expect(StyleSheet.flatten(b.props.style).alignSelf).toBe('stretch');
  expect(screen.getByLabelText('Misafir adı')).toHaveDisplayValue('Ali Veli');
  expect(mockPush).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Yine de kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(2));
  const [first, second] = bookingCalls().map((c) => c[1].body);
  expect(first.overrideOptions).toBe(false);
  expect(second).toEqual({ ...first, overrideOptions: true });
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/stays/S1'));
});

test('editing after option held drops the stale override and sends the edited form', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  bookingResults = [
    () =>
      conflict({
        code: 'OPTION_HELD',
        options: [{ roomId: 'r-1', roomName: '101', stayId: 'O1', guestName: 'Mustafa Uçar', optionExpiresAt: '2026-12-06T15:00:00Z' }],
      }),
    () => ok(created),
  ];
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali Veli Kaya');
  expect(screen.queryByRole('button', { name: 'Yine de kaydet' })).toBeNull();
  expect(screen.queryByText('Yine de kaydedersen opsiyon iptal olur.')).toBeNull();
  expect(screen.queryByText(/Mustafa Uçar/)).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(2));
  const second = bookingCalls()[1][1].body;
  expect(second.name).toBe('Ali Veli Kaya');
  expect(second.overrideOptions).toBe(false);
});

test('impossible dates in params fall back to defaults', async () => {
  mockParams = { roomId: 'r-1', checkIn: '2026-13-45', checkOut: '2026-02-30' };
  await render(wrap(<NewStay />));
  expect(await screen.findByText(`Geliş=${today()}`)).toBeOnTheScreen();
  expect(screen.getByText(`Çıkış=${addDays(today(), 1)}`)).toBeOnTheScreen();
});

test('a huge searched head count is capped at beds + 2', async () => {
  mockParams = { checkIn: addDays(today(), 1), checkOut: addDays(today(), 2), rooms: 'r-1,r-2', guests: '500' };
  await render(wrap(<NewStay />));
  // The first room takes the overflow, but never more than its beds + 2.
  await findGuests('101', 5);
  expect(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 1 gece' })).toBeOnTheScreen();
});

test('an arrival today gets an option until today 18:00, not tomorrow', async () => {
  // 07:00 UTC is 10:00 in Istanbul (UTC+3).
  jest.useFakeTimers({ now: new Date('2026-12-07T07:00:00Z') });
  mockParams = { roomId: 'r-1' };
  await render(wrap(<NewStay />));
  expect(await screen.findByText('Geliş=2026-12-07')).toBeOnTheScreen();
  await fillContact();

  await fireEvent.press(screen.getByRole('tab', { name: 'Opsiyonlu' }));
  expect(screen.getByText('Opsiyon bitiş günü=2026-12-07')).toBeOnTheScreen();
  expect(screen.getByText('Opsiyon bitiş saati=18:00')).toBeOnTheScreen();
  expect(bookingCalls()).toHaveLength(0);
  await fireEvent.press(screen.getByRole('button', { name: 'Opsiyonlu kaydet' }));

  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  const body = bookingCalls()[0][1].body;
  expect(body.option).toBe(true);
  expect(body.optionExpiresAt).toBe('2026-12-07T15:00:00.000Z');
  expect(body.checkIn).toBe('2026-12-07');
});

test('with Opsiyonlu picked the only save button saves an option; back on Kesin it saves a firm booking', async () => {
  mockParams = { roomId: 'r-1', checkIn: today() };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  expect(screen.getByRole('tab', { name: 'Kesin', selected: true })).toBeOnTheScreen();
  expect(screen.queryByText(/^Opsiyon bitiş günü=/)).toBeNull();

  await fireEvent.press(screen.getByRole('tab', { name: 'Opsiyonlu' }));
  expect(screen.getByText(/^Opsiyon bitiş günü=/)).toBeOnTheScreen();
  // The trap this replaced: a plain "Kaydet" next to the open expiry silently dropped the option.
  expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Opsiyonlu kaydet' })).toBeEnabled();

  await fireEvent.press(screen.getByRole('tab', { name: 'Kesin' }));
  expect(screen.queryByText(/^Opsiyon bitiş günü=/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.option).toBe(false);
});

test('the option default follows the arrival until the owner sets it', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-07T07:00:00Z') }); // 7 Dec 10:00 local
  mockParams = { roomId: 'r-1', checkIn: '2026-12-10' };
  await render(wrap(<NewStay />));
  await screen.findByText('Geliş=2026-12-10');
  await fillContact();
  await fireEvent.press(screen.getByRole('tab', { name: 'Opsiyonlu' }));
  expect(screen.getByText('Opsiyon bitiş günü=2026-12-08')).toBeOnTheScreen();
  expect(screen.getByText('Opsiyon bitiş saati=18:00')).toBeOnTheScreen();

  // Arrival tomorrow: noon of the arrival day is earlier.
  mockPicked = { Geliş: '2026-12-08' };
  await fireEvent.press(screen.getByRole('button', { name: 'Geliş' }));
  expect(screen.getByText('Opsiyon bitiş günü=2026-12-08')).toBeOnTheScreen();
  expect(screen.getByText('Opsiyon bitiş saati=12:00')).toBeOnTheScreen();

  // Once the owner picks a time, the arrival no longer moves it.
  mockPicked = { 'Opsiyon bitiş saati': '20:00', Geliş: '2026-12-12' };
  await fireEvent.press(screen.getByRole('button', { name: 'Opsiyon bitiş saati' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Geliş' }));
  expect(screen.getByText('Opsiyon bitiş günü=2026-12-08')).toBeOnTheScreen();
  expect(screen.getByText('Opsiyon bitiş saati=20:00')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Opsiyonlu kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.optionExpiresAt).toBe(zonedDateTimeToIso('2026-12-08', '20:00', TZ));
});

test('an option ending after the arrival day warns but still saves', async () => {
  const checkIn = addDays(today(), 2);
  mockParams = { roomId: 'r-1', checkIn };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('tab', { name: 'Opsiyonlu' }));
  expect(screen.queryByText('Opsiyon, misafirin geliş gününden sonra bitiyor.')).toBeNull();

  mockPicked = { 'Opsiyon bitiş günü': addDays(checkIn, 1) };
  await fireEvent.press(screen.getByRole('button', { name: 'Opsiyon bitiş günü' }));
  expect(screen.getByText('Opsiyon, misafirin geliş gününden sonra bitiyor.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Opsiyonlu kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
});

test('the 5 nights chip sets checkout five days after arrival', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { roomId: 'r-1', checkIn };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fireEvent.press(screen.getByRole('button', { name: '5 gece' }));
  expect(screen.getByText(`Çıkış=${addDays(checkIn, 5)}`)).toBeOnTheScreen();

  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.checkOut).toBe(addDays(checkIn, 5));
});

test('picking a checkout date sets the nights', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { roomId: 'r-1', checkIn };
  mockPicked = { Çıkış: addDays(checkIn, 4) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
  expect(screen.getByText('4 gece')).toBeOnTheScreen();
  expect(screen.getByText(`Çıkış=${addDays(checkIn, 4)}`)).toBeOnTheScreen();
});

test('guests per room stop at beds + 2', async () => {
  mockParams = { roomId: 'r-2', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('102', 2);
  await fireEvent.press(more('102'));
  await fireEvent.press(more('102'));
  expectGuests('102', 4);
  expect(more('102')).toBeDisabled();
});

test('a wrong phone is flagged while typing, before saving', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact('1234567890');
  expect(screen.getByText('Bu numara geçerli görünmüyor.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Telefon'), '05321112233');
  expect(screen.getByLabelText('Telefon')).toHaveDisplayValue('0532 111 22 33');
  expect(screen.queryByText('Bu numara geçerli görünmüyor.')).toBeNull();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeEnabled();
});

test('a short phone is flagged when the field is left', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact('0532 111 22');
  const tooShort = 'Numara eksik. Alan koduyla yazın, örneğin 0532 123 45 67.';
  const missingPhone = 'Kaydetmek için eksik: Telefon';
  // Still typing: no error yet, but nothing can be saved, and the missing line says why.
  expect(screen.queryByText(tooShort)).toBeNull();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
  expect(screen.getByText(missingPhone)).toBeOnTheScreen();
  // It is the bar's one message line.
  expect(within(screen.getByTestId('action-bar')).getByRole('alert')).toHaveTextContent(missingPhone);
  await fireEvent(screen.getByLabelText('Telefon'), 'blur');
  expect(screen.getByText(tooShort)).toBeOnTheScreen();

  // Back in the field and still short: the error stays until the number is whole.
  await fireEvent(screen.getByLabelText('Telefon'), 'focus');
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 111 22 3');
  expect(screen.getByText(tooShort)).toBeOnTheScreen();
  expect(screen.getByText(missingPhone)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 111 22 33');
  expect(screen.queryByText(tooShort)).toBeNull();
  expect(screen.queryByText(missingPhone)).toBeNull();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeEnabled();

  // A valid number starts over: shortening it again waits for the field to be left.
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 111 22 3');
  expect(screen.queryByText(tooShort)).toBeNull();
  expect(screen.getByText(missingPhone)).toBeOnTheScreen();
});

test('past arrival asks whether the guest is present', async () => {
  const checkIn = addDays(today(), -2);
  mockParams = { checkIn, checkOut: addDays(today(), 2), rooms: 'r-1', guests: '2' };
  await render(wrap(<NewStay />));
  expect(await screen.findByText('Misafir şu an pansiyonda mı?')).toBeOnTheScreen();
  // A past arrival is a ledger entry: no option.
  expect(screen.queryByRole('tab', { name: 'Opsiyonlu' })).toBeNull();

  await fillContact();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
  // Evet/Hayır is a pick-one group, like every other choice.
  expect(screen.getByLabelText('Misafir şu an pansiyonda mı?').props.accessibilityRole).toBe('radiogroup');
  expect(screen.getByRole('radio', { name: 'Hayır', checked: false })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Evet' }));
  expect(screen.getByRole('radio', { name: 'Evet', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeEnabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.guestPresent).toBe(true);
  expect(bookingCalls()[0][1].body.option).toBe(false);

  // A stay that is already over asks nothing.
  mockPicked = { Çıkış: today() };
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
  expect(screen.queryByText('Misafir şu an pansiyonda mı?')).toBeNull();
});

test('deposit is sent in kuruş only when tracking is on', async () => {
  depositTracking = true;
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  const received = await screen.findByRole('checkbox', { name: 'Kapora alındı mı?' });
  await fillContact();
  await fireEvent.press(received);
  await fireEvent.changeText(screen.getByLabelText('Kapora tutarı (TL)'), '150');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body).toMatchObject({ depositReceived: true, depositAmountMinor: 15000 });
});

test('deposit fields are hidden when tracking is off', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  expect(screen.queryByRole('checkbox', { name: 'Kapora alındı mı?' })).toBeNull();
});

test('save locks the buttons while sending', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  bookingResults = [() => new Promise(() => {})];
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  const save = screen.getByRole('button', { name: 'Kaydet' });
  await fireEvent.press(save);
  await fireEvent.press(save);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled());
  expect(bookingCalls()).toHaveLength(1);
});

test('success opens the first stay', async () => {
  mockParams = { checkIn: addDays(today(), 1), checkOut: addDays(today(), 2), rooms: 'r-1,r-3', guests: '3' };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/stays/S1'));
  expect(mockPush).toHaveBeenCalledTimes(1);
  // The form closes first, so the stay opens inside the tab the form was opened from.
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  expect(mockDismiss.mock.invocationCallOrder[0]).toBeLessThan(mockPush.mock.invocationCallOrder[0]);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['occupancy', 'p-1'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['availability', 'p-1'] });
});

test('success opens the stay without waiting for the refreshes', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await waitFor(() => expect(mockGet.mock.calls.some((c) => c[0] === '/api/pensions/{pid}/availability')).toBe(true));
  // From now on the availability refetch never answers (a weak link).
  const answer = mockGet.getMockImplementation() as (path: string) => Promise<unknown>;
  mockGet.mockImplementation((path: string) =>
    path === '/api/pensions/{pid}/availability' ? new Promise(() => {}) : answer(path),
  );
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/stays/S1'));
});

test('save before the lookup answers keeps the stored note', async () => {
  let answer: (v: unknown) => void = () => undefined;
  lookupResult = () => new Promise((resolve) => (answer = resolve));
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  // The booking waits for the lookup: sent with an empty note it would wipe the stored one.
  expect(bookingCalls()).toHaveLength(0);

  await act(async () => {
    answer(ok({ guest: { id: 'G1', name: 'Fatma Yılmaz', phone: '+905321112233', note: 'Konyalı', visitCount: 2 } }));
  });
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.note).toBe('Konyalı');
  expect(bookingCalls()[0][1].body.name).toBe('Ali Veli'); // what the owner typed wins
  expect(lookupCalls()).toHaveLength(1);
  expect(screen.getByLabelText('Not')).toHaveDisplayValue('Konyalı');
});

test('save shows loading while the phone lookup is pending', async () => {
  let answer: (v: unknown) => void = () => undefined;
  lookupResult = () => new Promise((resolve) => (answer = resolve));
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(screen.getByRole('button', { name: 'Kaydet' })).toBeBusy());
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
  expect(bookingCalls()).toHaveLength(0);

  await act(async () => {
    answer(ok({ guest: null }));
  });
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
});

test('leaving the form while the lookup is pending sends nothing', async () => {
  let answer: (v: unknown) => void = () => undefined;
  lookupResult = () => new Promise((resolve) => (answer = resolve));
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  const view = await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(lookupCalls()).toHaveLength(1));

  await view.unmount();
  await act(async () => {
    answer(ok({ guest: null }));
  });
  expect(bookingCalls()).toHaveLength(0);
  expect(mockPush).not.toHaveBeenCalled();
});

test('lookup network error is shown and no booking is sent', async () => {
  lookupResult = () => {
    throw networkError();
  };
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.')).toBeOnTheScreen();
  expect(bookingCalls()).toHaveLength(0);
  expect(mockPush).not.toHaveBeenCalled();
  // The form is kept and can be saved again.
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeEnabled();
});

test('guest fields stop at the backend limits', async () => {
  await render(wrap(<NewStay />));
  await screen.findByLabelText('Telefon');
  expect(screen.getByLabelText('Misafir adı').props.maxLength).toBe(80);
  expect(screen.getByLabelText('Not').props.maxLength).toBe(200);
});

test('Vazgeç (bottom) and the back arrow close an untouched form, and ask first once something is typed', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByText('Değişiklikler kaydedilmeyecek')).toBeNull();
  expect(mockBack).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
  expect(mockBack).toHaveBeenCalledTimes(2);

  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali');
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeOnTheScreen();
  expect(mockBack).toHaveBeenCalledTimes(2);
  await fireEvent.press(screen.getByRole('button', { name: 'Düzenlemeye devam et' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(3));
});

test('opened for a guest: the number is there, name and note come from the record, and leaving does not ask', async () => {
  lookupResult = () => ok({ guest: { id: 'G1', name: 'Fatma Yılmaz', phone: '+905321112233', note: 'Konyalı', visitCount: 2 } });
  mockParams = { phone: '905321112233' };
  await render(wrap(<NewStay />));
  expect(await screen.findByText('2 kez geldi')).toBeOnTheScreen();
  expect(screen.getByLabelText('Telefon')).toHaveDisplayValue('0532 111 22 33');
  expect(screen.getByLabelText('Misafir adı')).toHaveDisplayValue('Fatma Yılmaz');
  expect(screen.getByLabelText('Not')).toHaveDisplayValue('Konyalı');
  expect(lookupCalls()).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByText('Değişiklikler kaydedilmeyecek')).toBeNull();
  expect(mockBack).toHaveBeenCalledTimes(1);

  await fireEvent.changeText(screen.getByLabelText('Not'), 'Konyalı, sessiz oda');
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeOnTheScreen();
});

test('adding a room collapses the others to one line; tapping a line opens it', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { roomId: 'r-1', checkIn, checkOut: addDays(checkIn, 3) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  expect(screen.queryByRole('button', { name: 'Oda 101 · 2 kişi · 3 gece' })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Oda ekle' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 (2 kişilik)' }));
  expectGuests('102', 2);
  expect(screen.queryByLabelText('Oda 101 kişi sayısı')).toBeNull();
  expect(screen.getByRole('button', { name: 'Oda 101 · 2 kişi · 3 gece' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 · 2 kişi · 3 gece' }));
  expectGuests('101', 2);
  expect(screen.queryByLabelText('Oda 102 kişi sayısı')).toBeNull();
  expect(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 3 gece' })).toBeOnTheScreen();
});

test('a room with its own dates sends its own range, the other the common one', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { checkIn, checkOut: addDays(checkIn, 3), rooms: 'r-1,r-2' };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 3 gece' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' }));
  const own = screen.getByLabelText('Oda 102 tarihleri');
  await fireEvent.press(within(own).getByRole('button', { name: '2 gece' }));
  // Another room's line shows its own nights.
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 · 2 kişi · 3 gece' }));
  expect(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 2 gece' })).toBeOnTheScreen();

  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  const body = bookingCalls()[0][1].body;
  expect(body.checkIn).toBe(checkIn);
  expect(body.checkOut).toBe(addDays(checkIn, 3));
  expect(body.rooms).toEqual([
    { roomId: 'r-1', guestCount: 2 },
    { roomId: 'r-2', guestCount: 2, checkIn, checkOut: addDays(checkIn, 2) },
  ]);
});

test('a single room has no own-dates choice; only an added room gets it', async () => {
  mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  expect(screen.queryByRole('checkbox', { name: 'Bu odanın tarihleri farklı' })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Oda ekle' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 (2 kişilik)' }));
  expect(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' })).toBeOnTheScreen();

  // The first room always follows the booking dates.
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 · 2 kişi · 1 gece' }));
  expectGuests('101', 2);
  expect(screen.queryByRole('checkbox', { name: 'Bu odanın tarihleri farklı' })).toBeNull();
});

test('a room own arrival moves its range', async () => {
  const checkIn = addDays(today(), 1);
  mockParams = { checkIn, checkOut: addDays(checkIn, 3), rooms: 'r-1,r-2' };
  mockPicked = { 'Oda 102 geliş': addDays(checkIn, 1) };
  await render(wrap(<NewStay />));
  await findGuests('101', 2);
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 3 gece' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 geliş' }));
  await fillContact();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(bookingCalls()).toHaveLength(1));
  expect(bookingCalls()[0][1].body.rooms).toEqual([
    { roomId: 'r-1', guestCount: 2 },
    { roomId: 'r-2', guestCount: 2, checkIn: addDays(checkIn, 1), checkOut: addDays(checkIn, 4) },
  ]);

  // Unticking goes back to the common dates.
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' }));
  expect(screen.queryByLabelText('Oda 102 tarihleri')).toBeNull();
});

test('the option default follows the earliest room arrival', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-07T07:00:00Z') }); // 7 Dec 10:00 local
  mockParams = { checkIn: '2026-12-10', checkOut: '2026-12-13', rooms: 'r-1,r-2' };
  mockPicked = { 'Oda 102 geliş': '2026-12-08' };
  await render(wrap(<NewStay />));
  await screen.findByText('Geliş=2026-12-10');
  await fillContact();
  await fireEvent.press(screen.getByRole('tab', { name: 'Opsiyonlu' }));
  expect(screen.getByText('Opsiyon bitiş saati=18:00')).toBeOnTheScreen();

  // Room 102 now arrives tomorrow: the option ends at tomorrow noon, before that guest comes.
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 · 2 kişi · 3 gece' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 102 geliş' }));
  expect(screen.getByText('Opsiyon bitiş günü=2026-12-08')).toBeOnTheScreen();
  expect(screen.getByText('Opsiyon bitiş saati=12:00')).toBeOnTheScreen();

  // Back on the common dates: back to tomorrow evening.
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bu odanın tarihleri farklı' }));
  expect(screen.getByText('Opsiyon bitiş saati=18:00')).toBeOnTheScreen();
});

describe('look', () => {
  const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as StyleProp<ViewStyle>) ?? {};

  test('sections are headers and the visit count is a badge inside the name field', async () => {
    lookupResult = () => ok({ guest: { id: 'G1', name: 'Fatma Yılmaz', note: null, visitCount: 2 } });
    await render(wrap(<NewStay />));
    for (const title of ['Misafir', 'Tarihler', 'Odalar']) expect(await screen.findByRole('header', { name: title })).toBeOnTheScreen();
    const phone = screen.getByLabelText('Telefon');
    await fireEvent.changeText(phone, '0532 111 22 33');
    await fireEvent(phone, 'blur');

    await screen.findByText('2 kez geldi');
    const nameBox = screen.getAllByTestId('text-field-box').find((box) => within(box).queryByLabelText('Misafir adı'));
    expect(within(nameBox!).getByTestId('tag')).toHaveTextContent('2 kez geldi');
  });

  test('Kaydet is the one filled button in the action bar; Oda ekle is secondary', async () => {
    mockParams = { roomId: 'r-1', checkIn: addDays(today(), 1) };
    await render(wrap(<NewStay />));
    const bar = await screen.findByTestId('action-bar');
    const save = within(bar).getByRole('button', { name: 'Kaydet' });
    expect(flat(save).backgroundColor).toBe(light.primary);
    // "Oda ekle" is a secondary button with the add icon.
    const add = screen.getByRole('button', { name: 'Oda ekle' });
    expect(flat(add).borderColor).toBe(light.primary);
    expect(within(add).getByTestId('icon-add', { includeHiddenElements: true })).toBeTruthy();
    expect(within(bar).queryByRole('button', { name: 'Oda ekle' })).toBeNull();
  });
});
