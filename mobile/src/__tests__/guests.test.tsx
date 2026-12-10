import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import '@/i18n';

import Guests from '../../app/(app)/(tabs)/(guests)/guests';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

const mockPush = jest.fn();
const mockPost = jest.fn();

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: true, manage: true }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({ api: { POST: (...args: unknown[]) => mockPost(...args) } }));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
let results: unknown[];
let client: QueryClient;

function wrap(node: React.ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

const searches = () => mockPost.mock.calls.filter((c) => c[0] === '/api/pensions/{pid}/guests/search');

/** Lets the debounce elapse and the resulting request settle. */
async function settle(ms = 300) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStore.clear();
  results = [
    { id: 'G1', name: 'Ali Veli', phone: '+905321112233', note: null, visitCount: 3 },
    { id: 'G2', name: 'Ali Kaya', phone: null, note: null, visitCount: 1 },
  ];
  mockPost.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}/guests/search') return ok(results);
    throw new Error(`unexpected POST ${path}`);
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test('search waits for two characters', async () => {
  await render(wrap(<Guests />));
  // An empty box explains what to type and sends nothing.
  expect(screen.getByText('Ad ya da telefonla aramak için en az 2 karakter yazın.')).toBeOnTheScreen();
  const box = screen.getByLabelText('Misafir ara');

  await fireEvent.changeText(box, 'A');
  await settle(1000);
  expect(searches()).toHaveLength(0);

  await fireEvent.changeText(box, 'Al');
  await settle(200);
  expect(searches()).toHaveLength(0);
  await settle(100);
  expect(searches()).toHaveLength(1);
  expect(searches()[0][1]).toEqual({ params: { path: { pid: 'p-1' } }, body: { query: 'Al' } });
});

test('results show name phone and visit count', async () => {
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await settle();

  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.getByText('+905321112233 · 3 kez geldi')).toBeOnTheScreen();
  expect(screen.getByText('Ali Kaya')).toBeOnTheScreen();
  expect(screen.getByText('1 kez geldi')).toBeOnTheScreen();

  results = [];
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Zeynep');
  await settle();
  expect(await screen.findByText('Bu aramaya uyan misafir yok.')).toBeOnTheScreen();
});

test('first search shows loading until the answer', async () => {
  let answer: (v: unknown) => void = () => undefined;
  mockPost.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  expect(screen.queryByText('Yükleniyor…')).toBeNull(); // still typing
  await settle();

  expect(screen.getByText('Yükleniyor…')).toBeOnTheScreen();
  await act(async () => {
    answer(ok(results));
  });
  expect(await screen.findByText('Ali Veli')).toBeOnTheScreen();
  expect(screen.queryByText('Yükleniyor…')).toBeNull();
});

test('search box stops at the backend limit', async () => {
  await render(wrap(<Guests />));
  expect(screen.getByLabelText('Misafir ara').props.maxLength).toBe(50);
});

test('tapping a result opens the guest', async () => {
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await settle();

  await fireEvent.press(await screen.findByText('Ali Veli'));
  expect(mockPush).toHaveBeenCalledWith('/guests/G1');
});

const stored = () => JSON.parse(mockStore.get('guestSearchHistory.p-1') ?? '[]') as string[];

test('submitting the search saves the phrase; it is not saved while typing', async () => {
  await render(wrap(<Guests />));
  const box = screen.getByLabelText('Misafir ara');
  await fireEvent.changeText(box, 'Ali');
  await settle();
  expect(stored()).toEqual([]);

  await fireEvent(box, 'submitEditing');
  await act(async () => {});
  expect(stored()).toEqual(['Ali']);
});

test('tapping a result saves the phrase', async () => {
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await settle();
  await fireEvent.press(await screen.findByText('Ali Veli'));
  await act(async () => {});
  expect(stored()).toEqual(['Ali']);
});

test('an empty box shows the history; tapping one fills the box and searches', async () => {
  mockStore.set('guestSearchHistory.p-1', JSON.stringify(['Zeynep', 'Ali']));
  await render(wrap(<Guests />));
  await fireEvent(screen.getByLabelText('Misafir ara'), 'focus');
  expect(await screen.findByText('Zeynep')).toBeOnTheScreen();
  expect(screen.getByText('Ali')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Ali'));
  expect(screen.getByLabelText('Misafir ara').props.value).toBe('Ali');
  expect(screen.queryByText('Zeynep')).toBeNull();
  await settle();
  expect(searches()).toHaveLength(1);
});

test('Geçmişi temizle empties the history', async () => {
  mockStore.set('guestSearchHistory.p-1', JSON.stringify(['Zeynep', 'Ali']));
  await render(wrap(<Guests />));
  await fireEvent.press(await screen.findByRole('button', { name: 'Geçmişi temizle' }));
  await act(async () => {});
  expect(screen.queryByText('Zeynep')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Geçmişi temizle' })).toBeNull();
  expect(stored()).toEqual([]);
});

test('the cross clears the text and brings back the hint', async () => {
  await render(wrap(<Guests />));
  expect(screen.queryByLabelText('Aramayı temizle')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await fireEvent.press(screen.getByLabelText('Aramayı temizle'));
  expect(screen.getByLabelText('Misafir ara').props.value).toBe('');
  expect(screen.queryByLabelText('Aramayı temizle')).toBeNull();
});

test('result rows carry an initials avatar', async () => {
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await settle();
  await screen.findByText('Ali Veli');
  expect(screen.getByText('AV', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByText('AK', { includeHiddenElements: true })).toBeOnTheScreen();
});

test('the screen has a title header', async () => {
  await render(wrap(<Guests />));
  expect(screen.getByRole('header', { name: 'Misafirler' })).toBeOnTheScreen();
});

test('the history is one line of small chips, with a chip of the same size to clear it at the end', async () => {
  mockStore.set('guestSearchHistory.p-1', JSON.stringify(['Zeynep', 'Ali']));
  await render(wrap(<Guests />));
  await screen.findByRole('button', { name: 'Zeynep' });
  const tags = screen.getAllByTestId('tag');
  expect(tags).toHaveLength(3);
  expect(within(tags[2]).getByText('Temizle')).toBeOnTheScreen();
  expect(StyleSheet.flatten(tags[2].props.style).paddingVertical).toBe(StyleSheet.flatten(tags[0].props.style).paddingVertical);
});
