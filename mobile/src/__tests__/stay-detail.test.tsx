import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking, Share, type AlertButton } from 'react-native';

import '@/i18n';
import { addDays, formatDayLocative, formatRange, todayIn } from '@/stays/dates';

import StayDetail from '../../app/(app)/stays/[sid]/index';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
let mockEdit = true;
let mockPicked: Record<string, string> = {};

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
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

const stayGets = () => mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/stays/{sid}');
const posts = (path: string) => mockPost.mock.calls.filter((c) => c[0] === path);

function alertButtons(alert: jest.SpyInstance): AlertButton[] {
  return alert.mock.calls[alert.mock.calls.length - 1][2] as AlertButton[];
}
function press(buttons: AlertButton[], text: string) {
  const button = buttons.find((b) => b.text === text);
  if (!button) throw new Error(`no alert button ${text}`);
  button.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  mockPicked = {};
  stay = baseStay();
  postResults = {};
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') {
      return ok({
        id: 'p-1',
        name: 'Köy Pansiyon',
        timezone: TZ,
        locationUrl: 'https://maps.example/x',
        depositTracking: false,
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

test('check-in calls the endpoint and refreshes', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/check-in'] = () => {
    stay.status = 'CHECKED_IN';
    return ok({});
  };
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geldi' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/check-in')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/check-in')[0][1]).toEqual({ params: { path: { pid: 'p-1', sid: 'S1' } } });
  await waitFor(() => expect(stayGets().length).toBeGreaterThanOrEqual(2));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Geldi' })).toBeNull());
  expect(screen.getByLabelText('Geldi')).toBeOnTheScreen(); // the status badge
});

test('payment toggles received', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/payment'] = () => {
    stay.paymentReceived = true;
    return ok({});
  };
  await render(wrap(<StayDetail />));
  expect(await screen.findByText('Ödeme: Alınmadı')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Ödeme alındı' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/payment')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/payment')[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { received: true },
  });
  expect(await screen.findByText('Ödeme: Alındı')).toBeOnTheScreen();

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
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));

  expect(alert).toHaveBeenCalledTimes(1);
  expect(mockPost).not.toHaveBeenCalled();
  const buttons = alertButtons(alert);
  expect(buttons.map((b) => b.text)).toEqual(['Vazgeç', 'Sadece bu oda', 'Bütün rezervasyon']);
  press(buttons, 'Bütün rezervasyon');

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')[0][1]).toEqual({
    params: { path: { pid: 'p-1', sid: 'S1' } },
    body: { reason: 'CANCELLED', scope: 'BOOKING' },
  });
});

test('cancel without siblings asks only confirmation', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/cancel'] = () => ok({ cancelledStayIds: ['S1'] });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));

  const buttons = alertButtons(alert);
  expect(buttons.map((b) => b.text)).toEqual(['Vazgeç', 'İptal et']);
  press(buttons, 'Vazgeç');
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
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));
  press(alertButtons(alert), 'İptal et');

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
        // The new stay started before ours: the clash is shown on our arrival day.
        { roomId: 'r-1', roomName: '101', stayId: 'S9', guestName: 'Fatma Yılmaz', checkIn: addDays(today, -1), checkOut, status: 'CONFIRMED' },
      ],
      freeRooms: [{ roomId: 'r-3', name: '103', beds: 2, groupId: 'g-1' }],
    });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'İptal et' }));
  press(alertButtons(alert), 'İptal et');
  await fireEvent.press(await screen.findByRole('button', { name: 'Geri al' }));

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/restore')).toHaveLength(1));
  expect(await screen.findByText(`Oda 101, ${formatDayLocative(today)} Fatma Y. için dolu.`)).toBeOnTheScreen();
  expect(screen.getByText('Boş odalar: Oda 103.')).toBeOnTheScreen();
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

  const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string);
  expect(labels).toEqual(['+905321112233', 'Paylaş']);
  for (const name of ['Geldi', 'Ödeme alındı', 'Kesinleştir', 'Süreyi uzat', 'Boşalt', 'Gelmedi', 'İptal et']) {
    expect(screen.queryByRole('button', { name })).toBeNull();
  }
});

test('phone offers call and whatsapp', async () => {
  mockEdit = false; // calling works for viewers too
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: '+905321112233' }));

  const buttons = alertButtons(alert);
  expect(buttons.map((b) => b.text)).toEqual(['Ara', 'WhatsApp', 'Vazgeç']);
  press(buttons, 'Ara');
  expect(open).toHaveBeenLastCalledWith('tel:+905321112233');
  press(buttons, 'WhatsApp');
  expect(open).toHaveBeenLastCalledWith('https://wa.me/905321112233');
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
  await fireEvent.changeText(screen.getByLabelText('Opsiyon bitiş saati'), '20:30');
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
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Boşalt' }));
  press(alertButtons(alert), 'Boşalt');

  await waitFor(() => expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')).toHaveLength(1));
  expect(posts('/api/pensions/{pid}/stays/{sid}/cancel')[0][1].body).toEqual({ reason: 'OPTION_RELEASED', scope: 'STAY' });
});

test('stale write shows the changed message and re-reads the stay', async () => {
  postResults['/api/pensions/{pid}/stays/{sid}/check-in'] = () => conflict({ code: 'STAY_CHANGED' });
  await render(wrap(<StayDetail />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geldi' }));

  expect(await screen.findByText(/Bu kayıt az önce başka biri tarafından değiştirildi/)).toBeOnTheScreen();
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
