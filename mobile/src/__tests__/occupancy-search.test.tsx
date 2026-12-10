import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import '@/i18n';
import { addDays, todayIn } from '@/stays/dates';
import { OccupancySearch } from '@/stays/OccupancySearch';

const mockPush = jest.fn();
const mockGet = jest.fn();
let mockEdit = true;
// What each date field "picks" when pressed (the native picker is replaced by a button).
let mockPicked: Record<string, string> = {};
// Focus effects registered by the mocked useFocusEffect; focus() re-runs them like a screen regaining focus.
const mockFocusEffects = new Set<() => void | (() => void)>();

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(() => {
      mockFocusEffects.add(effect);
      const cleanup = effect();
      return () => {
        mockFocusEffects.delete(effect);
        if (typeof cleanup === 'function') cleanup();
      };
    }, [effect]),
}));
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
let availabilityResult: () => unknown;
let client: QueryClient;

function availabilityCalls() {
  return mockGet.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/availability');
}

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

/** The − / + of the guest count stepper. */
const guestsButton = (name: 'Artır' | 'Azalt') => within(screen.getByLabelText('Kişi sayısı')).getByRole('button', { name });

/** Lets the debounce elapse and the resulting request settle. */
async function settle(ms = 400) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** Simulates the screen regaining focus: runs every registered focus effect again. */
async function focus() {
  await act(async () => {
    [...mockFocusEffects].forEach((effect) => effect());
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockFocusEffects.clear();
  jest.clearAllMocks();
  mockEdit = true;
  mockPicked = {};
  availabilityResult = () => ok({ nights: 1, rooms: freeRooms });
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') {
      return ok({
        groups: [
          { id: 'g-1', name: 'Ana', isDefault: true, sortOrder: 0, rooms: [{ id: 'r-1', name: '101', beds: 3 }] },
          { id: 'g-2', name: 'Üst', isDefault: false, sortOrder: 1, rooms: [{ id: 'r-5', name: '305', beds: 5 }] },
        ],
      });
    }
    return availabilityResult();
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test('search sends dates and guests and lists rooms in server order', async () => {
  await render(wrap(<OccupancySearch />));
  // No button press: the defaults are searched as soon as the view opens.
  expect(await screen.findByText('Oda 102')).toBeOnTheScreen();
  expect(availabilityCalls()).toHaveLength(1);
  expect(availabilityCalls()[0][1].params).toEqual({
    path: { pid: 'p-1' },
    query: { checkIn: today(), checkOut: addDays(today(), 1), guests: 2 },
  });
  const names = screen.getAllByRole('checkbox').map((n) => n.props.accessibilityLabel);
  expect(names).toEqual(['Oda 102, 2 kişilik', 'Oda 101, 3 kişilik', 'Oda 201, 4 kişilik']);
});

test('rapid changes send one request with the final params, a later change sends another', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  const more = guestsButton('Artır');
  await fireEvent.press(more);
  await fireEvent.press(more);
  await fireEvent.press(more);
  await settle(300);
  expect(availabilityCalls()).toHaveLength(1);
  await settle(100);
  expect(availabilityCalls()).toHaveLength(2);
  expect(availabilityCalls()[1][1].params.query).toEqual({
    checkIn: today(),
    checkOut: addDays(today(), 1),
    guests: 5,
  });
  await fireEvent.press(guestsButton('Azalt'));
  await settle();
  expect(availabilityCalls()).toHaveLength(3);
  expect(availabilityCalls()[2][1].params.query.guests).toBe(4);
});

test('old results stay visible while the next search is loading', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  availabilityResult = () => new Promise(() => {});
  await fireEvent.press(guestsButton('Artır'));
  await settle();
  expect(availabilityCalls()).toHaveLength(2);
  expect(screen.getByText('Oda 102')).toBeOnTheScreen();
  // Rows from the older search cannot be picked until the new answer arrives.
  expect(screen.getByRole('checkbox', { name: 'Oda 102, 2 kişilik' })).toBeDisabled();
});

test('nights shown and checkout follows checkin', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  // The nights picker's stepper carries the night count.
  const nightsNow = () => screen.getByRole('adjustable', { name: /gece/ }).props.accessibilityValue.now;
  expect(nightsNow()).toBe(1);
  // A month end: check-out snaps across the month and year boundary.
  mockPicked = { Geliş: '2026-12-31' };
  await fireEvent.press(screen.getByRole('button', { name: 'Geliş' }));
  expect(screen.getByText('Çıkış=2027-01-01')).toBeOnTheScreen();
  expect(nightsNow()).toBe(1);
  // A checkout on or before the arrival also snaps to arrival + 1.
  mockPicked = { Çıkış: '2026-12-31' };
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
  expect(screen.getByText('Çıkış=2027-01-01')).toBeOnTheScreen();
  // A later checkout keeps and counts the nights.
  mockPicked = { Çıkış: '2027-01-03' };
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış' }));
  expect(nightsNow()).toBe(3);
});

test('select several rooms opens form with all of them', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  expect(screen.getByRole('button', { name: 'Seç' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Oda 201, 4 kişilik' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Seç' }));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/stays/new',
    params: { checkIn: today(), checkOut: addDays(today(), 1), rooms: 'r-1,r-3', guests: '2' },
  });
});

test('changing the inputs clears the picked rooms', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' }));
  expect(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' })).toBeChecked();
  await fireEvent.press(guestsButton('Artır'));
  await settle();
  expect(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' })).not.toBeChecked();
});

test('empty result shows no rooms message', async () => {
  availabilityResult = () => ok({ nights: 1, rooms: [] });
  await render(wrap(<OccupancySearch />));
  expect(await screen.findByText('Bu tarihlerde uygun oda yok')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Seç' })).toBeNull();
});

test('no room is big enough: says the pension has no such room', async () => {
  availabilityResult = () => ok({ nights: 1, rooms: [] });
  await render(wrap(<OccupancySearch />));
  expect(await screen.findByText('Bu tarihlerde uygun oda yok')).toBeOnTheScreen();
  const more = guestsButton('Artır');
  for (let i = 0; i < 4; i++) await fireEvent.press(more);
  await settle();
  expect(
    await screen.findByText('Pansiyonda 6 kişilik oda yok (en büyük oda 5 kişilik).'),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Bu tarihlerde uygun oda yok')).toBeNull();
});

test('nights chips set check-out to check-in plus the nights', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  await fireEvent.press(screen.getByRole('button', { name: '3 gece' }));
  expect(screen.getByText(`Çıkış=${addDays(today(), 3)}`)).toBeOnTheScreen();
  mockPicked = { Geliş: addDays(today(), 2) };
  await fireEvent.press(screen.getByRole('button', { name: 'Geliş' }));
  await fireEvent.press(screen.getByRole('button', { name: '7 gece' }));
  expect(screen.getByText(`Çıkış=${addDays(today(), 9)}`)).toBeOnTheScreen();
});

test('refetches availability when the screen regains focus', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  expect(availabilityCalls()).toHaveLength(1);
  await focus();
  await settle(0);
  expect(availabilityCalls()).toHaveLength(2);
});

test('clears picked rooms when the screen regains focus', async () => {
  await render(wrap(<OccupancySearch />));
  await screen.findByText('Oda 102');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' }));
  expect(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' })).toBeChecked();
  await focus();
  expect(screen.getByRole('checkbox', { name: 'Oda 101, 3 kişilik' })).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Seç' })).toBeDisabled();
});

test('viewer sees results without select button', async () => {
  mockEdit = false;
  await render(wrap(<OccupancySearch />));
  expect(await screen.findByLabelText('Oda 102, 2 kişilik')).toBeOnTheScreen();
  expect(screen.getByLabelText('Oda 201, 4 kişilik')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Seç' })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
});
