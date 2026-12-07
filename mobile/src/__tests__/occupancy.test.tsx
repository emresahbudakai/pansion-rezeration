import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { addDays, formatDay, todayIn } from '@/stays/dates';

import Occupancy from '../../app/(app)/(tabs)/(occupancy)/occupancy';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockViewGet = jest.fn();
const mockViewSet = jest.fn();
let mockEdit = true;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({ api: { GET: (...args: unknown[]) => mockGet(...args) } }));
jest.mock('@/stays/occupancyView', () => ({
  occupancyView: { get: () => mockViewGet(), set: (v: string) => mockViewSet(v) },
}));

const TZ = 'Europe/Istanbul';
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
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
    { id: 'g-2', name: 'Bahçe', isDefault: false, sortOrder: 1, rooms: [{ id: 'r-3', name: '201', beds: 2, groupId: 'g-2', sortOrder: 0 }] },
  ],
};

const today = () => todayIn(TZ);
const stays = () => [
  {
    stayId: 'S1',
    bookingId: 'B1',
    roomId: 'r-1',
    checkIn: addDays(today(), 1),
    checkOut: addDays(today(), 3),
    status: 'CONFIRMED',
    guestName: 'Fatma Yılmaz',
    guestCount: 2,
    paymentReceived: false,
  },
];

function occupancyFroms(): string[] {
  return mockGet.mock.calls
    .filter((c) => c[0] === '/api/pensions/{pid}/occupancy')
    .map((c) => c[1].params.query.from);
}

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  mockViewGet.mockResolvedValue('table');
  mockViewSet.mockResolvedValue(undefined);
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok(structure);
    return ok({ from: today(), to: addDays(today(), 7), stays: stays() });
  });
});

test('shows groups, rooms and bars for the week', async () => {
  await render(wrap(<Occupancy />));
  expect(await screen.findByText('Bahçe')).toBeOnTheScreen();
  expect(screen.queryByText('Ana')).toBeNull();
  expect(screen.getByText('Oda 101')).toBeOnTheScreen();
  expect(screen.getByText('Oda 102')).toBeOnTheScreen();
  expect(screen.getByText('Oda 201')).toBeOnTheScreen();
  const bar = screen.getByLabelText(/^Oda 101, Fatma Yılmaz, .+, Bekleniyor$/);
  expect(bar).toBeOnTheScreen();
  expect(screen.getByText(/Fatma Y\./)).toBeOnTheScreen();
  expect(screen.getByText(/₺/)).toHaveStyle({ color: '#C62828' });
  expect(screen.getByLabelText(`${formatDay(today())}, Bugün`)).toBeOnTheScreen();
});

test('a cell covered by a stay is not reachable as an empty cell', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const covered = addDays(today(), 1);
  expect(screen.queryByLabelText(new RegExp(`^Oda 101, ${formatDay(covered)}, boş`))).toBeNull();
  expect(screen.getByLabelText(new RegExp(`^Oda 101, ${formatDay(today())}, boş`))).toBeOnTheScreen();
});

test('viewer empty cells do not offer a new booking', async () => {
  mockEdit = false;
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  expect(screen.queryByLabelText(/Yeni rezervasyon için dokunun/)).toBeNull();
  expect(screen.getAllByLabelText(/^Oda 201, .*, boş$/).length).toBeGreaterThan(0);
});

test('taps are ignored while the next week is loading', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  mockGet.mockImplementation(async (path: string, opts: { params: { query?: { from: string } } }) => {
    if (path === '/api/pensions/{pid}/occupancy') return new Promise(() => {});
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    return ok(structure);
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki hafta' }));
  await waitFor(() => expect(occupancyFroms()).toContain(addDays(today(), 7)));
  await fireEvent.press(screen.getAllByLabelText(/^Oda 201, .*, boş/)[0]);
  expect(mockPush).not.toHaveBeenCalled();
});

test('next week requests from + 7', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki hafta' }));
  await waitFor(() => expect(occupancyFroms()).toContain(addDays(today(), 7)));
});

test('today button returns to today', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const title = (from: string) => `${formatDay(from)} – ${formatDay(addDays(from, 6))}`;
  expect(screen.getByRole('header', { name: title(today()) })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki hafta' }));
  await waitFor(() => expect(screen.getByRole('header', { name: title(addDays(today(), 7)) })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Bugün' }));
  await waitFor(() => expect(screen.getByRole('header', { name: title(today()) })).toBeOnTheScreen());
  expect(await screen.findByLabelText(/^Oda 101, Fatma Yılmaz/)).toBeOnTheScreen();
});

test('tapping a bar opens the stay', async () => {
  await render(wrap(<Occupancy />));
  await fireEvent.press(await screen.findByLabelText(/^Oda 101, Fatma Yılmaz/));
  expect(mockPush).toHaveBeenCalledWith('/stays/S1');
});

test('tapping an empty cell opens the new booking form with room and day', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const day = today();
  const label = new RegExp(`^Oda 201, .*, boş`);
  const cells = screen.getAllByLabelText(label);
  await fireEvent.press(cells[0]);
  expect(mockPush).toHaveBeenCalledWith(`/stays/new?roomId=r-3&checkIn=${day}`);
});

test('viewerEmptyCellDoesNothing', async () => {
  mockEdit = false;
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const cells = screen.getAllByLabelText(/^Oda 201, .*, boş/);
  await fireEvent.press(cells[0]);
  expect(mockPush).not.toHaveBeenCalled();
});

test('a tap before the stored view arrives wins over it', async () => {
  let resolveView: (v: string) => void = () => {};
  mockViewGet.mockReturnValue(new Promise((r) => (resolveView = r)));
  await render(wrap(<Occupancy />));
  await fireEvent.press(screen.getByRole('tab', { name: 'Ara' }));
  expect(await screen.findByRole('button', { name: 'Kişi artır' })).toBeOnTheScreen();
  await act(async () => {
    resolveView('table');
  });
  expect(screen.getByRole('button', { name: 'Kişi artır' })).toBeOnTheScreen();
  expect(screen.queryByText('Bahçe')).toBeNull();
});

test('remembers the last view', async () => {
  mockViewGet.mockResolvedValue('search');
  await render(wrap(<Occupancy />));
  expect(await screen.findByRole('button', { name: 'Kişi artır' })).toBeOnTheScreen();
  expect(screen.queryByText('Bahçe')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Tablo' }));
  expect(mockViewSet).toHaveBeenCalledWith('table');
  expect(await screen.findByText('Bahçe')).toBeOnTheScreen();
});
