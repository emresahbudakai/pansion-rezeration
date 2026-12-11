import { initials } from '@/ui/initials';

// Estimated width of one character of the bar's texts (13 px semibold, 12 px regular), a little generous.
const NAME_CHAR = 7.2;
const DETAIL_CHAR = 6;

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');

/**
 * What a calendar bar has room for: the full name, else the first name, else the initials; the second line (people and
 * nights) only when it fits too. `width` is the room left for text.
 */
export function barText(name: string, detail: string, width: number, fontScale: number): { name: string; detail: string | null } {
  const full = tidy(name);
  const fits = (text: string, char: number) => text.length * char * fontScale <= width;
  const first = full.split(' ')[0];
  return {
    name: fits(full, NAME_CHAR) ? full : fits(first, NAME_CHAR) ? first : initials(full),
    detail: fits(detail, DETAIL_CHAR) ? detail : null,
  };
}

/** "Mehmet Ali Kaya" -> "Mehmet K.", for the small room boxes. */
export function shortName(name: string): string {
  const words = tidy(name).split(' ');
  return words.length > 1 ? `${words[0]} ${words[words.length - 1][0].toLocaleUpperCase('tr-TR')}.` : words[0];
}
