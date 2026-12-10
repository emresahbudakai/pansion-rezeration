import { initials } from '@/ui/initials';

// Estimated width of one character of the bar's 11 px semibold text, a little generous so a name that "fits" really does.
const CHAR_WIDTH = 6.6;

/**
 * The longest text the bar has room for: the full name with the nights ("Ayşe Yılmaz : 5 gece"), the full name, else
 * the initials. `width` is the room left for text.
 */
export function barText(name: string, nights: string, width: number, fontScale: number): string {
  const full = name.trim().replace(/\s+/g, ' ');
  const fits = (text: string) => text.length * CHAR_WIDTH * fontScale <= width;
  const withNights = `${full} : ${nights}`;
  return fits(withNights) ? withNights : fits(full) ? full : initials(full);
}
