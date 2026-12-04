import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { addDays, todayIn } from '@/stays/dates';
import { OccupancySearch } from '@/stays/OccupancySearch';

const mockPush = jest.fn();
const mockGet = jest.fn();
let mockEdit = true;
// What each date field "picks" when pressed (the native picker is replaced by a button).
let mockPicked: Record<string, string> = {};

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/api/client', () => ({ api: { GET: (...args: unknown[]) => mockGet(...args) } }));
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
const today = () => todayIn(TZ);
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const freeRooms = [
  { roomId: 'r-2', name: '102', beds: 2, groupId: 'g-1' },
  { roomId: 'r-1', name: '101', beds: 3, groupId: 'g-1' },
  { roomId: 'r-3', name: '201', beds: 4, groupId: 'g-2' },
];
let availabilityResult: unknown;

function availabilityCalls() {
  return mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/availability');
}

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

async function search() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Boş oda ara' }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  mockPicked = {};
  availabilityResult = ok({ nights: 1, rooms: freeRooms });
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    return availabilityResult;
  });
});

test('search sends dates and guests and lists rooms in server order', async () => {
  await render(wrap(<OccupancySearch />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Kişi artır' }));
  await search();
  expect(await screen.findByText('102')).toBeOnTheScreen();
  expect(availabilityCalls()[0][1].params).toEqual({
    path: { pid: 'p-1' },
    query: { checkIn: today(), checkOut: addDays(today(), 1), guests: 3 },
  });
  const names = screen.getAllByRole('checkbox').map((n) => n.props.accessibilityLabel);
  expect(names).toEqual(['102, 2 yatak', '101, 3 yatak', '201, 4 yatak']);
});

test('nights shown and checkout follows checkin', async () => {
  await render(wrap(<OccupancySearch />));
  expect(await screen.findByText('1 gece')).toBeOnTheScreen();
  const checkIn = addDays(today(), 9);
  mockPicked = { Geliş: checkIn };
  await fireEvent.press(screen.getByRole('button', { name: 'Geliş' }));
  expect(screen.getByText(`Çıkış=${addDays(checkIn, 1)}`)).toBeOnTheScreen();
  expect(screen.getByText('1 gece')).toBeOnTheScreen();
  // A checkout on or before the arrival also snaps to arrival + 1.
  mockPicked = { Çıkış: checkIn };
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
  expect(screen.getByText(`Çıkış=${addDays(checkIn, 1)}`)).toBeOnTheScreen();
  // A later checkout keeps and counts the nights.
  mockPicked = { Çıkış: addDays(checkIn, 3) };
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
  expect(screen.getByText('3 gece')).toBeOnTheScreen();
});

test('select several rooms opens form with all of them', async () => {
  await render(wrap(<OccupancySearch />));
  await search();
  const select = await screen.findByRole('button', { name: 'Seç' });
  expect(select).toBeDisabled();
  await fireEvent.press(screen.getByRole('checkbox', { name: '101, 3 yatak' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: '201, 4 yatak' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Seç' }));
  expect(mockPush).toHaveBeenCalledWith(
    `/stays/new?checkIn=${today()}&checkOut=${addDays(today(), 1)}&rooms=r-1,r-3&guests=2`,
  );
});

test('empty result shows no rooms message', async () => {
  availabilityResult = ok({ nights: 1, rooms: [] });
  await render(wrap(<OccupancySearch />));
  await search();
  expect(await screen.findByText('Bu tarihlerde uygun oda yok')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Seç' })).toBeNull();
});

test('viewer sees results without select button', async () => {
  mockEdit = false;
  await render(wrap(<OccupancySearch />));
  await search();
  expect(await screen.findByLabelText('102, 2 yatak')).toBeOnTheScreen();
  expect(screen.getByLabelText('201, 4 yatak')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Seç' })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  await waitFor(() => expect(availabilityCalls()).toHaveLength(1));
});
