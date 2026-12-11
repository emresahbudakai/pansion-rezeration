// Dotted and dotless i are named: the default upper/lower casing turns them into the English ones.
const upper = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
const lower = (s: string) => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();

// The Turkish alphabet, with q, w and x where a foreign name would be looked for.
const ALPHABET = 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ';
/** Names that start with no letter (a digit, a sign); listed last. */
const OTHER = '#';

/** The alphabet's letter of one upper-case character (Â counts as A), or undefined. */
function letterIn(char: string): string | undefined {
  if (char === '') return undefined;
  if (ALPHABET.includes(char)) return char;
  const base = char.normalize('NFD').charAt(0);
  return ALPHABET.includes(base) ? base : undefined;
}

export const letterOf = (name: string): string => letterIn(upper(name.trim()).charAt(0)) ?? OTHER;

/** Compares in Turkish order with a plain string compare: a collator is slow for a whole book on the phone. */
function sortKey(name: string): string {
  return Array.from(upper(name.trim()), (c) => {
    if (c === ' ') return ' ';
    const letter = letterIn(c);
    return letter ? String.fromCharCode(64 + ALPHABET.indexOf(letter)) : `~${c}`;
  }).join('');
}

export type BookRow<G> = { kind: 'letter'; letter: string } | { kind: 'guest'; letter: string; guest: G };

/** The guests in Turkish order, a letter row before the first guest of each letter. */
export function bookRows<G extends { name: string }>(guests: G[]): BookRow<G>[] {
  const sorted = guests.map((guest) => ({ guest, key: sortKey(guest.name) })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const rows: BookRow<G>[] = [];
  let last: string | undefined;
  for (const { guest } of sorted) {
    const letter = letterOf(guest.name);
    if (letter !== last) rows.push({ kind: 'letter', letter });
    last = letter;
    rows.push({ kind: 'guest', letter, guest });
  }
  return rows;
}

// As the backend folds names for its search, character by character (the length stays the same).
const PLAIN: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
const fold = (s: string) => lower(s).replace(/[çğıöşü]/g, (c) => PLAIN[c]);

/** The name cut around the searched part; the match is empty when the name does not hold it (e.g. found by phone). */
export function splitMatch(name: string, query: string): [before: string, match: string, after: string] {
  const wanted = fold(query.trim());
  const at = wanted === '' ? -1 : fold(name).indexOf(wanted);
  return at < 0 ? [name, '', ''] : [name.slice(0, at), name.slice(at, at + wanted.length), name.slice(at + wanted.length)];
}
