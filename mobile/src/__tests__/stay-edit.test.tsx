import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { light } from '@/theme/colors';

import StayDetail from '../../app/(app)/(tabs)/(occupancy,today,guests)/stays/[sid]/index';
import EditStay from '../../app/(app)/stays/[sid]/edit';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
let mockPicked: Record<string, string> = {};

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: true, manage: true }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: mockBack }),
  useLocalSearchParams: () => ({ sid: 'S1' }),
  // The header is drawn by the navigator; here the form's header-left ("Vazgeç") is rendered in place.
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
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

const TZ = 'Europe/Istanbul';
const STAY_PATH = '/api/pensions/{pid}/stays/{sid}';
const GUEST_PATH = '/api/pensions/{pid}/guests/{gid}';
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
  ],
};

type Stay = Record<string, unknown> & { guest: Record<string, unknown> };
const baseStay = (): Stay => ({
  id: 'S1',
  bookingId: 'B1',
  roomId: 'r-1',
  checkIn: '2026-12-06',
  checkOut: '2026-12-08',
  guestCount: 2,
  status: 'CONFIRMED',
  paymentReceived: false,
  depositReceived: false,
  roomName: '101',
  guest: { id: 'G1', name: 'Ali Veli', phone: '+905321112233', note: null },
  siblings: [],
});

let stay: Stay;
let depositTracking: boolean;
let freeIds: string[];
let optionRoomIds: string[];
let patchResults: Record<string, (() => unknown)[]>;
let client: QueryClient;

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

const patches = (path: string) => mockPatch.mock.calls.filter((c) => c[0] === path);
const stayGets = () => mockGet.mock.calls.filter((c) => c[0] === STAY_PATH);
/** Checkout is picked through the "Tarih seç" link, which shows the date field. */
async function pickCheckOut() {
  if (!screen.queryByRole('button', { name: 'Çıkış' })) await fireEvent.press(screen.getByRole('button', { name: 'Tarih seç' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
}

async function renderEdit() {
  await render(wrap(<EditStay />));
  await screen.findByLabelText('Misafir adı');
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPicked = {};
  stay = baseStay();
  depositTracking = false;
  // The stay fills its own room.
  freeIds = ['r-2'];
  optionRoomIds = [];
  patchResults = {};
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') {
      return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ, depositTracking, countryCode: 'TR', morningTime: '08:00', eveningTime: '20:00', myRole: 'OWNER' });
    }
    if (path === '/api/pensions/{pid}/structure') return ok(structure);
    if (path === '/api/pensions/{pid}/availability') {
      return ok({ nights: 2, rooms: structure.groups[0].rooms.filter((x) => freeIds.includes(x.id)).map((x) => ({ ...x, roomId: x.id })), optionRoomIds });
    }
    if (path === STAY_PATH) return ok(JSON.parse(JSON.stringify(stay)));
    throw new Error(`unexpected GET ${path}`);
  });
  mockPatch.mockImplementation(async (path: string) => {
    const next = patchResults[path]?.shift();
    if (next) return next();
    return ok({});
  });
});

afterEach(() => {
  client?.clear();
});

test('plus one night sends absolute checkout', async () => {
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Uzat' }));
  await fireEvent.press(screen.getByRole('button', { name: '+1 gece' }));

  await waitFor(() => expect(patches(STAY_PATH)).toHaveLength(1));
  expect(patches(STAY_PATH)[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { checkOut: '2026-12-09', overrideOptions: false },
  });
});

test('new checkout date from the picker extends the stay', async () => {
  mockPicked = { 'Yeni çıkış tarihi': '2026-12-11' };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Uzat' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Yeni çıkış tarihi' }));

  await waitFor(() => expect(patches(STAY_PATH)).toHaveLength(1));
  expect(patches(STAY_PATH)[0][1].body).toEqual({ checkOut: '2026-12-11', overrideOptions: false });
});

test('edit button opens the edit screen', async () => {
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  expect(mockPush).toHaveBeenCalledWith('/stays/S1/edit');
});

test('room change sends roomId', async () => {
  await renderEdit();
  await fireEvent.press(screen.getByRole('radio', { name: 'Oda 102 (2 kişilik)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(patches(STAY_PATH)).toHaveLength(1);
  expect(patches(STAY_PATH)[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { roomId: 'r-2', overrideOptions: false },
  });
  expect(patches(GUEST_PATH)).toHaveLength(0);
});

test('guest name edit calls updateGuest only', async () => {
  await renderEdit();
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali Veli Kaya');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(patches(STAY_PATH)).toHaveLength(0);
  expect(patches(GUEST_PATH)).toHaveLength(1);
  expect(patches(GUEST_PATH)[0][1]).toEqual({
    params: { path: { pid: 'p-1', gid: 'G1' } },
    body: { name: 'Ali Veli Kaya' },
  });
});

test('guest fields stop at the backend limits', async () => {
  await renderEdit();
  expect(screen.getByLabelText('Misafir adı').props.maxLength).toBe(80);
  expect(screen.getByLabelText('Not').props.maxLength).toBe(200);
});

test('no change sends nothing and goes back', async () => {
  await renderEdit();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(mockBack).toHaveBeenCalled();
  expect(mockPatch).not.toHaveBeenCalled();
});

test('stay first, then guest', async () => {
  mockPicked = { 'Çıkış': '2026-12-10' };
  await renderEdit();
  await pickCheckOut();
  await fireEvent.changeText(screen.getByLabelText('Not'), 'Konyalı');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(mockPatch.mock.calls.map((c) => c[0])).toEqual([STAY_PATH, GUEST_PATH]);
  expect(patches(STAY_PATH)[0][1].body).toEqual({ checkOut: '2026-12-10', overrideOptions: false });
  expect(patches(GUEST_PATH)[0][1].body).toEqual({ note: 'Konyalı' });
});

test('a refused save opens the taken-room window and keeps the edits', async () => {
  patchResults[STAY_PATH] = [
    () =>
      conflict({
        code: 'STAY_CONFLICT',
        conflicts: [{ stayId: 'X', roomId: 'r-1', roomName: '101', checkIn: '2026-12-09', checkOut: '2026-12-12', guestName: 'Fatma Yılmaz', status: 'CONFIRMED' }],
        freeRooms: [{ roomId: 'r-2', name: '102' }],
      }),
  ];
  mockPicked = { 'Çıkış': '2026-12-10' };
  await renderEdit();
  await pickCheckOut();
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali Veli Kaya');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText('Oda 101 bu tarihlerde dolu')).toBeOnTheScreen();
  const dialog = screen.getByTestId('dialog');
  expect(within(dialog).getByText('Lütfen başka bir oda ya da tarih seçin.')).toBeOnTheScreen();
  expect(within(dialog).getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByText(/Boş odalar|için dolu/)).toBeNull();
  await fireEvent.press(within(dialog).getByRole('button', { name: 'Tamam' }));
  await waitFor(() => expect(screen.queryByTestId('dialog')).toBeNull());

  expect(screen.getByText('Çıkış=2026-12-10')).toBeOnTheScreen();
  expect(screen.getByLabelText('Misafir adı')).toHaveDisplayValue('Ali Veli Kaya');
  // The guest is not written when the stay was refused.
  expect(patches(GUEST_PATH)).toHaveLength(0);
  expect(mockBack).not.toHaveBeenCalled();

  // Another room can be picked and saved.
  await fireEvent.press(screen.getByRole('radio', { name: 'Oda 102 (2 kişilik)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(patches(STAY_PATH)[1][1].body).toEqual({ roomId: 'r-2', checkOut: '2026-12-10', overrideOptions: false });
  expect(screen.queryByTestId('dialog')).toBeNull();
});

test('a taken room is dimmed and locked, the own room never is', async () => {
  freeIds = [];
  await renderEdit();
  const taken = await screen.findByRole('radio', { name: 'Oda 102 (2 kişilik), Dolu' });
  expect(taken).toBeDisabled();
  const own = screen.getByRole('radio', { name: 'Oda 101 (3 kişilik)' });
  expect(own).toBeEnabled();
  expect(own).toBeChecked();
});

test('a room held by an option is marked and can be picked', async () => {
  freeIds = [];
  optionRoomIds = ['r-1', 'r-2'];
  await renderEdit();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Oda 102 (2 kişilik), Opsiyonlu' }));
  expect(screen.getByRole('radio', { name: 'Oda 102 (2 kişilik), Opsiyonlu' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Oda 101 (3 kişilik)' })).not.toBeChecked();
});

test('dates on which the newly picked room is taken open the window and go back to the own room', async () => {
  mockPicked = { 'Çıkış': '2026-12-10' };
  await renderEdit();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Oda 102 (2 kişilik)' }));
  freeIds = [];
  await pickCheckOut();
  expect(await screen.findByText('Oda 102 bu tarihlerde dolu')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Oda 101 (3 kişilik)' })).toBeChecked());
  expect(screen.queryByTestId('dialog')).toBeNull();
  expect(screen.getByText('Çıkış=2026-12-10')).toBeOnTheScreen();
  expect(mockPatch).not.toHaveBeenCalled();
});

test('a refused Uzat opens the window; Tamam leaves the date choice open and no error line', async () => {
  patchResults[STAY_PATH] = [
    () =>
      conflict({
        code: 'STAY_CONFLICT',
        conflicts: [{ stayId: 'X', roomId: 'r-1', roomName: '101', checkIn: '2026-12-08', checkOut: '2026-12-12', guestName: 'Fatma Yılmaz', status: 'CONFIRMED' }],
        freeRooms: [],
      }),
  ];
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Uzat' }));
  await fireEvent.press(screen.getByRole('button', { name: '+1 gece' }));

  expect(await screen.findByText('Oda 101 bu tarihlerde dolu')).toBeOnTheScreen();
  expect(screen.getByText(/başka bir çıkış tarihi seçin/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await waitFor(() => expect(screen.queryByTestId('dialog')).toBeNull());
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('button', { name: '+1 gece' })).toBeEnabled();
});

test('staleEditShowsChangedMessage', async () => {
  patchResults[STAY_PATH] = [
    () => {
      // Someone else changed the head count meanwhile.
      stay.guestCount = 3;
      return conflict({ code: 'STAY_CHANGED' });
    },
  ];
  mockPicked = { 'Çıkış': '2026-12-10' };
  await renderEdit();
  expect(stayGets()).toHaveLength(1);
  await pickCheckOut();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(
    await screen.findByText('Bu kayıt az önce başka biri tarafından değiştirildi. Güncel hali gösteriliyor, lütfen tekrar deneyin.'),
  ).toBeOnTheScreen();
  // A one-line refusal is the bar's message, right above Kaydet.
  expect(within(screen.getByTestId('action-bar')).getByRole('alert')).toHaveTextContent(/başka biri tarafından değiştirildi/);
  await waitFor(() => expect(stayGets().length).toBeGreaterThanOrEqual(2));
  // The fresh head count shows; what the user typed stays.
  expect(await screen.findByText('3 kişi')).toBeOnTheScreen();
  expect(screen.getByText('Çıkış=2026-12-10')).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();

  // Saving again sends only the user's change, never the old head count.
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(patches(STAY_PATH)).toHaveLength(2));
  expect(patches(STAY_PATH)[1][1].body).toEqual({ checkOut: '2026-12-10', overrideOptions: false });
});

test('option held offers override, and editing drops the stale override', async () => {
  const held = () =>
    conflict({
      code: 'OPTION_HELD',
      options: [{ roomId: 'r-1', roomName: '101', stayId: 'O1', guestName: 'Mustafa Uçar', optionExpiresAt: '2026-12-09T15:00:00Z' }],
    });
  patchResults[STAY_PATH] = [held, held];
  mockPicked = { 'Çıkış': '2026-12-10' };
  await renderEdit();
  await pickCheckOut();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();
  expect(screen.getByText(/Mustafa Uçar/)).toBeOnTheScreen();
  // The notice sits in the form; the bar holds only its buttons.
  const bar = screen.getByTestId('action-bar');
  expect(within(bar).queryByText(/Mustafa Uçar/)).toBeNull();
  expect(within(bar).getByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();
  // Every bar button spans the bar.
  for (const b of within(bar).getAllByRole('button')) expect(StyleSheet.flatten(b.props.style).alignSelf).toBe('stretch');

  // The owner edits the stay: the notice and its override no longer apply.
  mockPicked = { 'Çıkış': '2026-12-11' };
  await pickCheckOut();
  expect(screen.queryByRole('button', { name: 'Yine de kaydet' })).toBeNull();
  expect(screen.queryByText(/Mustafa Uçar/)).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Yine de kaydet' }));
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(patches(STAY_PATH).map((c) => c[1].body)).toEqual([
    { checkOut: '2026-12-10', overrideOptions: false },
    { checkOut: '2026-12-11', overrideOptions: false },
    { checkOut: '2026-12-11', overrideOptions: true },
  ]);
});

test('phone taken shows who has it', async () => {
  patchResults[GUEST_PATH] = [
    () => conflict({ code: 'PHONE_TAKEN', otherGuestId: 'G9', otherGuestName: 'Fatma Yılmaz' }),
  ];
  await renderEdit();
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 999 88 77');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(
    await screen.findByText('Bu numara Fatma Yılmaz adlı misafirde kayıtlı. Misafirler ekranından birleştirebilirsiniz.'),
  ).toBeOnTheScreen();
  expect(patches(GUEST_PATH)[0][1].body).toEqual({ phone: '0532 999 88 77' });
  expect(screen.getByLabelText('Telefon')).toHaveDisplayValue('0532 999 88 77');
  expect(mockBack).not.toHaveBeenCalled();
});

test('stay saved but guest refused says so and keeps the form', async () => {
  patchResults[GUEST_PATH] = [() => conflict({ code: 'PHONE_TAKEN', otherGuestId: 'G9', otherGuestName: 'Fatma Yılmaz' })];
  mockPicked = { 'Çıkış': '2026-12-10' };
  await renderEdit();
  await pickCheckOut();
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 999 88 77');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText(/^Rezervasyon kaydedildi, misafir bilgileri kaydedilemedi: Bu numara Fatma Yılmaz/)).toBeOnTheScreen();
  expect(patches(STAY_PATH)).toHaveLength(1);
  expect(screen.getByLabelText('Telefon')).toHaveDisplayValue('0532 999 88 77');
  expect(mockBack).not.toHaveBeenCalled();
});

test('deposit is edited only when tracking is on', async () => {
  depositTracking = true;
  await renderEdit();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Kapora alındı mı?' }));
  await fireEvent.changeText(screen.getByLabelText('Kapora tutarı (TL)'), '150,5');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(patches(STAY_PATH)[0][1].body).toEqual({ depositReceived: true, depositAmountMinor: 15050, overrideOptions: false });
});

test('deposit fields are hidden when tracking is off', async () => {
  await renderEdit();
  expect(screen.queryByRole('checkbox', { name: 'Kapora alındı mı?' })).toBeNull();
});

test('a wrong phone is flagged while typing, before saving', async () => {
  await renderEdit();
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '1234567890');
  expect(screen.getByText('Bu numara geçerli görünmüyor.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
  expect(mockPatch).not.toHaveBeenCalled();
});

test('nights chips and the guest stepper edit the stay', async () => {
  await renderEdit();
  // 101 has 3 beds: up to 5 guests.
  const guests = screen.getByLabelText('Kişi sayısı');
  for (let i = 0; i < 4; i++) await fireEvent.press(within(guests).getByRole('button', { name: 'Artır' }));
  expect(guests).toHaveAccessibilityValue({ text: '5 kişi' });
  await fireEvent.press(screen.getByRole('button', { name: '5 gece' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(patches(STAY_PATH)[0][1].body).toEqual({ checkOut: '2026-12-11', guestCount: 5, overrideOptions: false });
});

test('Vazgeç closes an untouched edit, and asks first once a field changed', async () => {
  await renderEdit();
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByText('Değişiklikler kaydedilmeyecek')).toBeNull();
  expect(mockBack).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('radio', { name: 'Oda 102 (2 kişilik)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeOnTheScreen();
  expect(mockBack).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Düzenlemeye devam et' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(2));
});

test('edit form: section headers and the same primary Kaydet in the action bar', async () => {
  await renderEdit();
  for (const title of ['Oda', 'Tarihler', 'Misafir']) expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
  const save = within(screen.getByTestId('action-bar')).getByRole('button', { name: 'Kaydet' });
  expect(StyleSheet.flatten(save.props.style).backgroundColor).toBe(light.primary);
});

test('the room choice comes last, right before the buttons', async () => {
  await renderEdit();
  const headers = screen.getAllByRole('header').map((h) => h.props.children);
  expect(headers[headers.length - 1]).toBe('Oda');
});
