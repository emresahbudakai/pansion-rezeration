import { initials } from '@/ui/initials';

// Estimated width of one character of the bar's 11 px semibold text, a little generous so a name that "fits" really does.
const CHAR_WIDTH = 6.6;

/** The guest's full name when the bar has room for all of it, else the initials. `width` is the room left for text. */
export function barText(name: string, width: number, fontScale: number): string {
  const full = name.trim().replace(/\s+/g, ' ');
  return full.length * CHAR_WIDTH * fontScale <= width ? full : initials(full);
}
