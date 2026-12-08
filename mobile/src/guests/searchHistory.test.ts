import { addToHistory, clearAllHistory, clearHistory, loadHistory } from './searchHistory';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

beforeEach(() => mockStore.clear());

test('empty by default', async () => {
  expect(await loadHistory('p1')).toEqual([]);
});

test('trims, ignores phrases under 2 characters, newest first', async () => {
  await addToHistory('p1', '  Ali  ');
  await addToHistory('p1', 'A');
  await addToHistory('p1', '   ');
  expect(await addToHistory('p1', 'Veli')).toEqual(['Veli', 'Ali']);
  expect(await loadHistory('p1')).toEqual(['Veli', 'Ali']);
});

test('dedupes case-insensitively and moves the phrase to the top', async () => {
  await addToHistory('p1', 'Ali');
  await addToHistory('p1', 'Veli');
  expect(await addToHistory('p1', 'ALİ')).toEqual(['ALİ', 'Veli']);
  expect(await addToHistory('p1', 'veli')).toEqual(['veli', 'ALİ']);
});

test('keeps at most 5', async () => {
  for (const p of ['aa', 'bb', 'cc', 'dd', 'ee', 'ff']) await addToHistory('p1', p);
  expect(await loadHistory('p1')).toEqual(['ff', 'ee', 'dd', 'cc', 'bb']);
});

test('histories are per pension', async () => {
  await addToHistory('p1', 'Ali');
  await addToHistory('p2', 'Veli');
  expect(await loadHistory('p1')).toEqual(['Ali']);
  expect(await loadHistory('p2')).toEqual(['Veli']);
  await clearHistory('p1');
  expect(await loadHistory('p1')).toEqual([]);
  expect(await loadHistory('p2')).toEqual(['Veli']);
});

test('corrupt stored data reads as empty', async () => {
  mockStore.set('guestSearchHistory.p1', '{oops');
  expect(await loadHistory('p1')).toEqual([]);
});

test('clearAllHistory wipes every pension without knowing ids', async () => {
  await addToHistory('p1', 'Ali');
  await addToHistory('p2', 'Veli');
  await clearAllHistory();
  expect(await loadHistory('p1')).toEqual([]);
  expect(await loadHistory('p2')).toEqual([]);
  expect([...mockStore.keys()]).toEqual([]);
});

test('overlapping adds both persist, with the index intact', async () => {
  await Promise.all([addToHistory('p1', 'Ali'), addToHistory('p1', 'Veli'), addToHistory('p2', 'Ayse')]);
  expect((await loadHistory('p1')).sort()).toEqual(['Ali', 'Veli']);
  expect(JSON.parse(mockStore.get('guestSearchHistory.index')!).sort()).toEqual(['p1', 'p2']);
});

test('a SecureStore read failure is treated as empty history', async () => {
  const SecureStore = jest.requireMock('expo-secure-store');
  SecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore invalidated'));
  expect(await loadHistory('p1')).toEqual([]);
});
