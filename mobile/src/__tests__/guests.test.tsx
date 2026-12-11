import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { FlatList, Linking } from 'react-native';

import '@/i18n';
import { light } from '@/theme/colors';

import Guests from '../../app/(app)/(tabs)/(guests)/guests';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

const mockPush = jest.fn();
const mockPost = jest.fn();
const mockGet = jest.fn();
let mockEdit = true;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: true }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({ api: { GET: (...args: unknown[]) => mockGet(...args), POST: (...args: unknown[]) => mockPost(...args) } }));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
let results: unknown[];
let book: unknown[];
let bookFails: boolean;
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
  mockEdit = true;
  bookFails = false;
  book = [
    { id: 'G3', name: 'Şule Er', phone: '+905421112233', note: null, visitCount: 0 },
    { id: 'G1', name: 'Ali Veli', phone: '+905321112233', note: null, visitCount: 3 },
    { id: 'G2', name: 'Ayşe Kaya', phone: null, note: null, visitCount: 1 },
  ];
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', countryCode: 'TR' });
    if (path === '/api/pensions/{pid}/guests') {
      return bookFails ? { error: {}, response: { ok: false, status: 500 } } : ok(book);
    }
    throw new Error(`unexpected GET ${path}`);
  });
  mockPost.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}/guests/search') return ok(results);
    throw new Error(`unexpected POST ${path}`);
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

const guestNames = () =>
  within(screen.getByTestId('guest-book'))
    .getAllByRole('button')
    .filter((b) => b.props.accessibilityState?.expanded !== undefined)
    .map((b) => b.props.accessibilityLabel as string);
const actionLabels = () =>
  within(screen.getByTestId('guest-actions'))
    .getAllByRole('button')
    .map((b) => b.props.accessibilityLabel as string);

test('every guest is listed under letters, in Turkish order', async () => {
  await render(wrap(<Guests />));
  await settle(0);
  expect(guestNames()).toEqual(['Ali Veli, 0532 111 22 33, 3 kez geldi', 'Ayşe Kaya, Telefonu yok, 1 kez geldi', 'Şule Er, 0542 111 22 33']);
  const letters = within(screen.getByTestId('guest-book')).getAllByRole('header').map((h) => h.props.children);
  expect(letters).toEqual(['A', 'Ş']);
  expect(screen.getByText('3 misafir')).toBeOnTheScreen();
  expect(searches()).toHaveLength(0);
});

test('a tap opens Detay, Ara, WhatsApp and Rezervasyon under the guest; a second tap closes them', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(wrap(<Guests />));
  await settle(0);
  expect(screen.queryByTestId('guest-actions')).toBeNull();
  await fireEvent.press(screen.getByLabelText(/^Ali Veli, 0532/));
  expect(actionLabels()).toEqual(['Detay, Ali Veli', 'Ara, Ali Veli', 'WhatsApp, Ali Veli', 'Rezervasyon, Ali Veli']);
  expect(mockPush).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByLabelText('Ara, Ali Veli'));
  expect(openURL).toHaveBeenLastCalledWith('tel:+905321112233');
  await fireEvent.press(screen.getByLabelText('WhatsApp, Ali Veli'));
  expect(openURL).toHaveBeenLastCalledWith('https://wa.me/905321112233');
  await fireEvent.press(screen.getByLabelText('Detay, Ali Veli'));
  expect(mockPush).toHaveBeenLastCalledWith('/guests/G1');
  await fireEvent.press(screen.getByLabelText('Rezervasyon, Ali Veli'));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/stays/new', params: { phone: '905321112233' } });

  // Another guest takes the actions over; without a number there is nobody to call or to book for.
  await fireEvent.press(screen.getByLabelText(/^Ayşe Kaya, /));
  expect(actionLabels()).toEqual(['Detay, Ayşe Kaya']);
  await fireEvent.press(screen.getByLabelText(/^Ayşe Kaya, /));
  expect(screen.queryByTestId('guest-actions')).toBeNull();
});

test('a viewer cannot book', async () => {
  mockEdit = false;
  await render(wrap(<Guests />));
  await settle(0);
  await fireEvent.press(screen.getByLabelText(/^Ali Veli, 0532/));
  expect(actionLabels()).toEqual(['Detay, Ali Veli', 'Ara, Ali Veli', 'WhatsApp, Ali Veli']);
});

test('the letters at the side appear when the list does not fit, and jump to a letter', async () => {
  const scrollTo = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => undefined);
  await render(wrap(<Guests />));
  await settle(0);
  const root = screen.getByTestId('guest-book-root');
  const layout = (height: number) => fireEvent(root, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });
  await layout(5000);
  const index = () => screen.queryByTestId('letter-index', { includeHiddenElements: true });
  expect(index()).toBeNull();
  await layout(100);
  // Two letters, 20 high each: the second one.
  await fireEvent(index()!, 'responderGrant', { nativeEvent: { locationY: 30 } });
  expect(scrollTo).toHaveBeenLastCalledWith({ offset: expect.any(Number), animated: false });
  expect(scrollTo.mock.calls.at(-1)![0].offset).toBeGreaterThan(0);
  const calls = scrollTo.mock.calls.length;
  await fireEvent(index()!, 'responderMove', { nativeEvent: { locationY: 35 } }); // the same letter
  expect(scrollTo).toHaveBeenCalledTimes(calls);
  await fireEvent(index()!, 'responderMove', { nativeEvent: { locationY: -10 } });
  expect(scrollTo).toHaveBeenLastCalledWith({ offset: 0, animated: false });

  // Scrolling moves the marked letter.
  const letterColor = (letter: string) => within(index()!).getByText(letter, { includeHiddenElements: true });
  expect(letterColor('A')).toHaveStyle({ color: light.primary });
  await fireEvent.scroll(screen.getByTestId('guest-book'), {
    nativeEvent: { contentOffset: { x: 0, y: 2000 }, contentSize: { width: 300, height: 2100 }, layoutMeasurement: { width: 300, height: 100 } },
  });
  expect(letterColor('Ş')).toHaveStyle({ color: light.primary });
  scrollTo.mockRestore();
});

test('no guests yet, and a failed list with a retry', async () => {
  bookFails = true;
  await render(wrap(<Guests />));
  await settle(0);
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  bookFails = false;
  book = [];
  await fireEvent.press(screen.getByLabelText('Tekrar dene'));
  await settle(0);
  expect(screen.getByText(/^Henüz misafir yok/)).toBeOnTheScreen();
});

test('search waits for two characters', async () => {
  await render(wrap(<Guests />));
  const box = screen.getByLabelText('Misafir ara');

  await fireEvent.changeText(box, 'A');
  await settle(1000);
  expect(searches()).toHaveLength(0);
  // One character only explains itself; the whole book stays.
  expect(screen.getByText('Aramak için en az 2 karakter yazın.')).toBeOnTheScreen();
  expect(guestNames()).toHaveLength(3);

  await fireEvent.changeText(box, 'Al');
  await settle(200);
  expect(searches()).toHaveLength(0);
  await settle(100);
  expect(searches()).toHaveLength(1);
  expect(searches()[0][1]).toEqual({ params: { path: { pid: 'p-1' } }, body: { query: 'Al' } });
});

test('results show name, phone and visit count, with the searched part marked', async () => {
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'ali');
  await settle();

  expect(await screen.findByText('2 sonuç')).toBeOnTheScreen();
  expect(guestNames()).toEqual(['Ali Veli, 0532 111 22 33, 3 kez geldi', 'Ali Kaya, Telefonu yok, 1 kez geldi']);
  expect(screen.getAllByText('Ali')).toHaveLength(2);

  results = [];
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Zeynep');
  await settle();
  expect(await screen.findByText('Bu aramaya uyan misafir yok.')).toBeOnTheScreen();
});

test('first search shows loading until the answer', async () => {
  let answer: (v: unknown) => void = () => undefined;
  mockPost.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  await render(wrap(<Guests />));
  await settle(0);
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  expect(screen.queryByText('Yükleniyor…')).toBeNull(); // still typing
  await settle();

  expect(screen.getByText('Yükleniyor…')).toBeOnTheScreen();
  await act(async () => {
    answer(ok(results));
  });
  expect(await screen.findByLabelText(/^Ali Veli, /)).toBeOnTheScreen();
  expect(screen.queryByText('Yükleniyor…')).toBeNull();
});

test('search box stops at the backend limit', async () => {
  await render(wrap(<Guests />));
  expect(screen.getByLabelText('Misafir ara').props.maxLength).toBe(50);
});

test('a result opens the same actions', async () => {
  await render(wrap(<Guests />));
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await settle();

  await fireEvent.press(await screen.findByLabelText(/^Ali Veli, /));
  await fireEvent.press(screen.getByLabelText('Detay, Ali Veli'));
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
  await fireEvent.press(await screen.findByLabelText(/^Ali Veli, /));
  await act(async () => {});
  expect(stored()).toEqual(['Ali']);
});

test('the last searches show only while the empty box is focused; tapping one searches it', async () => {
  mockStore.set('guestSearchHistory.p-1', JSON.stringify(['Zeynep', 'Ali']));
  await render(wrap(<Guests />));
  await settle(0);
  const box = screen.getByLabelText('Misafir ara');
  expect(screen.queryByText('Zeynep')).toBeNull();
  await fireEvent(box, 'focus');
  expect(await screen.findByText('Zeynep')).toBeOnTheScreen();
  await fireEvent(box, 'blur');
  expect(screen.queryByText('Zeynep')).toBeNull();

  await fireEvent(box, 'focus');
  await fireEvent.press(screen.getByRole('button', { name: 'Ali' }));
  expect(screen.getByLabelText('Misafir ara').props.value).toBe('Ali');
  expect(screen.queryByText('Zeynep')).toBeNull();
  await settle();
  expect(searches()).toHaveLength(1);
});

test('focusing without any history shows no list of searches', async () => {
  await render(wrap(<Guests />));
  await fireEvent(screen.getByLabelText('Misafir ara'), 'focus');
  expect(screen.queryByTestId('recent-searches')).toBeNull();
});

test('Geçmişi temizle empties the history', async () => {
  mockStore.set('guestSearchHistory.p-1', JSON.stringify(['Zeynep', 'Ali']));
  await render(wrap(<Guests />));
  await fireEvent(screen.getByLabelText('Misafir ara'), 'focus');
  await fireEvent.press(await screen.findByRole('button', { name: 'Geçmişi temizle' }));
  await act(async () => {});
  expect(screen.queryByTestId('recent-searches')).toBeNull();
  expect(stored()).toEqual([]);
});

test('the cross clears the text and brings back the book', async () => {
  await render(wrap(<Guests />));
  expect(screen.queryByLabelText('Aramayı temizle')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Misafir ara'), 'Ali');
  await fireEvent.press(screen.getByLabelText('Aramayı temizle'));
  expect(screen.getByLabelText('Misafir ara').props.value).toBe('');
  expect(screen.queryByLabelText('Aramayı temizle')).toBeNull();
  await settle();
  expect(guestNames()).toHaveLength(3);
});


test('the screen has a title header', async () => {
  await render(wrap(<Guests />));
  expect(screen.getByRole('header', { name: 'Misafirler' })).toBeOnTheScreen();
});
