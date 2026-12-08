import * as SecureStore from 'expo-secure-store';

// Guest names are personal data (KVKK): the history lives only on this device (never sent to the backend)
// and is wiped on sign-out. SecureStore cannot list keys, so an index key remembers which pensions have history.
const PREFIX = 'guestSearchHistory.';
const INDEX_KEY = `${PREFIX}index`;
const MAX_ITEMS = 5;
const MIN_CHARS = 2;

const keyFor = (pensionId: string) => `${PREFIX}${pensionId}`;

async function readList(key: string): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

// Writes are read-modify-write on shared keys: run them one after another so overlapping calls cannot lose an entry.
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

export function loadHistory(pensionId: string): Promise<string[]> {
  return readList(keyFor(pensionId));
}

/** Trimmed, at least 2 characters, case-insensitive dedupe, newest first, at most 5. Returns the new list. */
export function addToHistory(pensionId: string, phrase: string): Promise<string[]> {
  return serialized(() => add(pensionId, phrase));
}

async function add(pensionId: string, phrase: string): Promise<string[]> {
  const current = await loadHistory(pensionId);
  const trimmed = phrase.trim();
  if (trimmed.length < MIN_CHARS) return current;
  const lower = trimmed.toLocaleLowerCase('tr');
  const next = [trimmed, ...current.filter((p) => p.toLocaleLowerCase('tr') !== lower)].slice(0, MAX_ITEMS);
  await SecureStore.setItemAsync(keyFor(pensionId), JSON.stringify(next));
  const index = await readList(INDEX_KEY);
  if (!index.includes(pensionId)) await SecureStore.setItemAsync(INDEX_KEY, JSON.stringify([...index, pensionId]));
  return next;
}

export function clearHistory(pensionId: string): Promise<void> {
  return serialized(() => clear(pensionId));
}

async function clear(pensionId: string): Promise<void> {
  await SecureStore.deleteItemAsync(keyFor(pensionId));
  const index = await readList(INDEX_KEY);
  if (index.includes(pensionId)) {
    const rest = index.filter((id) => id !== pensionId);
    if (rest.length === 0) await SecureStore.deleteItemAsync(INDEX_KEY);
    else await SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(rest));
  }
}

/** For sign-out: every pension's history, without needing to know the ids. */
export function clearAllHistory(): Promise<void> {
  return serialized(clearAll);
}

async function clearAll(): Promise<void> {
  const index = await readList(INDEX_KEY);
  await Promise.all(index.map((id) => SecureStore.deleteItemAsync(keyFor(id))));
  await SecureStore.deleteItemAsync(INDEX_KEY);
}
