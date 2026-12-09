import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { addDays, formatRange, todayIn } from '@/stays/dates';

import GuestDetail from '../../app/(app)/(tabs)/(occupancy,today,guests)/guests/[gid]';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
let mockEdit = true;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  useLocalSearchParams: () => ({ gid: 'THIS' }),
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
  },
}));

const TZ = 'Europe/Istanbul';
const today = todayIn(TZ);
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const refused = (status: number, body: unknown) => ({ error: body, response: { ok: false, status } });

const stay = (stayId: string, roomName: string, checkIn: string, checkOut: string, status: string, cancelReason: string | null = null) => ({
  stayId,
  bookingId: `b-${stayId}`,
  roomId: `r-${roomName}`,
  roomName,
  checkIn,
  checkOut,
  guestCount: 2,
  status,
  cancelReason,
});

type Guest = { id: string; name: string; phone: string | null; note: string | null; visitCount: number };
let guest: Guest;
let client: QueryClient;

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

const guestGets = () => mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/guests/{gid}');

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  guest = { id: 'THIS', name: 'Ali Veli', phone: '+905321112233', note: 'Konyalı', visitCount: 3 };
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Köy Pansiyon', timezone: TZ, countryCode: 'TR' });
    if (path === '/api/pensions/{pid}/guests/{gid}') {
      return ok({
        guest: { ...guest },
        stays: [
          stay('S-PAST', '102', addDays(today, -10), addDays(today, -7), 'CHECKED_OUT'),
          stay('S-NOW', '101', addDays(today, -1), addDays(today, 2), 'CHECKED_IN'),
          stay('S-ENDS', '104', addDays(today, -2), today, 'CHECKED_IN'),
          stay('S-CANCEL', '103', addDays(today, 5), addDays(today, 7), 'CANCELLED', 'NO_SHOW'),
          stay('S-NEXT', '105', addDays(today, 20), addDays(today, 22), 'CONFIRMED'),
        ],
      });
    }
    throw new Error(`unexpected GET ${path}`);
  });
  mockPatch.mockImplementation(async (path: string) => {
    throw new Error(`unexpected PATCH ${path}`);
  });
  mockPost.mockImplementation(async (path: string) => {
    throw new Error(`unexpected POST ${path}`);
  });
});

afterEach(() => {
  client?.clear();
  jest.restoreAllMocks();
});

test('stays grouped into upcoming past and cancelled', async () => {
  await render(wrap(<GuestDetail />));

  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.getByText('+905321112233')).toBeOnTheScreen();
  expect(screen.getByText('Konyalı')).toBeOnTheScreen();

  const upcoming = within(screen.getByTestId('section-upcoming'));
  expect(upcoming.getByText('Gelecek')).toBeOnTheScreen();
  // Earliest first; a stay leaving today is no longer upcoming.
  expect(upcoming.getAllByText(/^Oda /).map((n) => n.props.children)).toEqual(['Oda 101', 'Oda 105']);
  expect(upcoming.getByText(`${formatRange(addDays(today, 20), addDays(today, 22))} · 2 kişi`)).toBeOnTheScreen();

  const past = within(screen.getByTestId('section-past'));
  expect(past.getByText('Geçmiş')).toBeOnTheScreen();
  expect(past.getAllByText(/^Oda /).map((n) => n.props.children)).toEqual(['Oda 104', 'Oda 102']);

  const cancelled = within(screen.getByTestId('section-cancelled'));
  expect(cancelled.getByText('İptal')).toBeOnTheScreen();
  expect(cancelled.getAllByText(/^Oda /).map((n) => n.props.children)).toEqual(['Oda 103']);
  // The reason, not just "cancelled".
  expect(cancelled.getByText('Gelmedi')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Oda 105'));
  expect(mockPush).toHaveBeenCalledWith('/stays/S-NEXT');
});

test('edit name saves and refreshes', async () => {
  mockPatch.mockImplementation(async () => {
    guest.name = 'Ali Can';
    return ok({ ...guest });
  });
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali Can');
  const getsBefore = guestGets().length;
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch).toHaveBeenCalledWith('/api/pensions/{pid}/guests/{gid}', {
    params: { path: { pid: 'p-1', gid: 'THIS' } },
    body: { name: 'Ali Can' },
  });
  expect(await screen.findByText('Ali Can')).toBeOnTheScreen();
  expect(guestGets().length).toBeGreaterThan(getsBefore);
  // Back to the view: the form is closed.
  expect(screen.queryByLabelText('Misafir adı')).toBeNull();
});

test('Vazgeç with edits asks first; without edits it closes the form right away', async () => {
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByLabelText('Misafir adı')).toBeNull();

  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali Can');
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Düzenlemeye devam et' }));
  expect(screen.getByLabelText('Misafir adı').props.value).toBe('Ali Can');
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await waitFor(() => expect(screen.queryByLabelText('Misafir adı')).toBeNull());
  expect(mockPatch).not.toHaveBeenCalled();
});

test('phone taken asks to merge and merges the other guest into this one', async () => {
  mockPatch.mockImplementation(async () =>
    refused(409, { code: 'PHONE_TAKEN', otherGuestId: 'OTHER', otherGuestName: 'Ayşe Demir' }),
  );
  mockPost.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}/guests/{gid}/merge') {
      // The backend keeps the source's phone and the sent name and note.
      guest = { id: 'THIS', name: 'Ali Can', phone: '+905329998877', note: 'Bursalı', visitCount: 5 };
      return ok({ ...guest });
    }
    throw new Error(`unexpected POST ${path}`);
  });
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), 'Ali Can ');
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 999 88 77');
  await fireEvent.changeText(screen.getByLabelText('Not'), 'Bursalı');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await screen.findByTestId('dialog');
  expect(mockPatch.mock.calls[0][1].body).toEqual({ name: 'Ali Can', phone: '0532 999 88 77', note: 'Bursalı' });
  expect(within(screen.getByTestId('dialog')).getByText('Bu numara Ayşe Demir adlı misafirde kayıtlı, iki kaydı birleştirelim mi?')).toBeOnTheScreen();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Evet' }));

  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
  expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/guests/{gid}/merge', {
    params: { path: { pid: 'p-1', gid: 'THIS' } },
    body: { sourceGuestId: 'OTHER', name: 'Ali Can', note: 'Bursalı' },
  });
  // Stays on this guest, back in view mode, showing the merged record.
  expect(await screen.findByText('+905329998877')).toBeOnTheScreen();
  expect(screen.getByText('Ali Can')).toBeOnTheScreen();
  expect(screen.getByText('Bursalı')).toBeOnTheScreen();
  expect(screen.getByText('5 kez geldi')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Misafir adı')).toBeNull();
  expect(mockReplace).not.toHaveBeenCalled();
  const roots = invalidate.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey[0]);
  expect(roots).toEqual(expect.arrayContaining(['guest', 'guest-search', 'stay', 'occupancy']));
});

/** Edits the phone (and the note when given), saves, and says yes to the merge; returns the merge body. */
async function mergeWith(note?: string) {
  mockPatch.mockImplementation(async () =>
    refused(409, { code: 'PHONE_TAKEN', otherGuestId: 'OTHER', otherGuestName: 'Ayşe Demir' }),
  );
  mockPost.mockImplementation(async () => ok({ ...guest }));
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 999 88 77');
  if (note !== undefined) await fireEvent.changeText(screen.getByLabelText('Not'), note);
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await screen.findByTestId('dialog');
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Evet' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
  return mockPost.mock.calls[0][1].body;
}

test('merge without any note keeps the other guest note', async () => {
  guest.note = null;
  // No note key: the backend keeps OTHER's note instead of clearing it.
  expect(await mergeWith()).toEqual({ sourceGuestId: 'OTHER', name: 'Ali Veli' });
});

test('merge after clearing this guest note sends the clear', async () => {
  // THIS had a note and the owner emptied it: a deliberate clear.
  expect(await mergeWith('')).toEqual({ sourceGuestId: 'OTHER', name: 'Ali Veli', note: '' });
});

test('merge returns to view without waiting for refreshes', async () => {
  mockPatch.mockImplementation(async () =>
    refused(409, { code: 'PHONE_TAKEN', otherGuestId: 'OTHER', otherGuestName: 'Ayşe Demir' }),
  );
  mockPost.mockImplementation(async () => ok({ ...guest }));
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 999 88 77');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await screen.findByTestId('dialog');

  // From now on the guest refetch never answers (a weak link).
  const answer = mockGet.getMockImplementation() as (path: string) => Promise<unknown>;
  mockGet.mockImplementation((path: string) =>
    path === '/api/pensions/{pid}/guests/{gid}' ? new Promise(() => {}) : answer(path),
  );
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Evet' }));

  expect(await screen.findByRole('button', { name: 'Düzenle' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Misafir adı')).toBeNull();
});

test('guest form fields stop at the backend limits', async () => {
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  expect(screen.getByLabelText('Misafir adı').props.maxLength).toBe(80);
  expect(screen.getByLabelText('Not').props.maxLength).toBe(200);
});

test('a wrong phone is flagged while typing, before saving', async () => {
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '1234567890');
  expect(screen.getByText('Bu numara geçerli görünmüyor.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Telefon'), '05329998877');
  expect(screen.getByLabelText('Telefon')).toHaveDisplayValue('0532 999 88 77');
  expect(screen.queryByText('Bu numara geçerli görünmüyor.')).toBeNull();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeEnabled();
});

test('declining merge keeps the form', async () => {
  mockPatch.mockImplementation(async () =>
    refused(409, { code: 'PHONE_TAKEN', otherGuestId: 'OTHER', otherGuestName: 'Ayşe Demir' }),
  );
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  await fireEvent.changeText(screen.getByLabelText('Telefon'), '0532 999 88 77');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await screen.findByTestId('dialog');

  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Hayır' }));

  expect(mockPost).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Telefon').props.value).toBe('0532 999 88 77');
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
});

test('viewerSeesNoGuestEdit', async () => {
  mockEdit = false;
  await render(wrap(<GuestDetail />));

  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Düzenle' })).toBeNull();
  expect(screen.queryByLabelText('Misafir adı')).toBeNull();
  // Calling still works for a viewer: the same Ara / WhatsApp tiles as the stay detail.
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await fireEvent.press(screen.getByRole('button', { name: 'Ara' }));
  expect(open).toHaveBeenCalledWith('tel:+905321112233');
});

test('header matches the stay detail: avatar, name, phone and the Ara / WhatsApp tiles', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(wrap(<GuestDetail />));
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.getByText('AV', { includeHiddenElements: true })).toBeOnTheScreen();
  const tiles = within(screen.getByTestId('action-tiles'));
  expect(tiles.getByRole('button', { name: 'Ara' })).toBeOnTheScreen();
  expect(tiles.queryByRole('button', { name: 'Paylaş' })).toBeNull();
  await fireEvent.press(tiles.getByRole('button', { name: 'WhatsApp' }));
  expect(open).toHaveBeenCalledWith(expect.stringContaining('wa.me'));
});

test('a guest without a phone has no tiles', async () => {
  guest.phone = null;
  await render(wrap(<GuestDetail />));
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.queryByTestId('action-tiles')).toBeNull();
});

test('saving sits in the action bar', async () => {
  await render(wrap(<GuestDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));
  expect(within(screen.getByTestId('action-bar')).getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
  // What is still missing is the bar's one message line, as in the stay forms.
  await fireEvent.changeText(screen.getByLabelText('Misafir adı'), '');
  expect(within(screen.getByTestId('action-bar')).getByRole('alert')).toHaveTextContent('Kaydetmek için eksik: Misafir adı');
});
