import type { components } from '@/api/schema';
import type { Palette } from '@/theme/colors';

export type StayKind = 'option' | 'optionExpired' | 'confirmed' | 'overdue' | 'checkedIn' | 'checkedOut' | 'cancelled';

type Status = components['schemas']['StayDto']['status'];

export function stayKind(
  s: { status: Status; checkIn: string; optionExpiresAt?: string | null },
  today: string,
  now: Date,
): StayKind {
  switch (s.status) {
    case 'CANCELLED':
      return 'cancelled';
    case 'CHECKED_IN':
      return 'checkedIn';
    case 'CHECKED_OUT':
      return 'checkedOut';
    case 'OPTION':
      return s.optionExpiresAt && new Date(s.optionExpiresAt).getTime() <= now.getTime() ? 'optionExpired' : 'option';
    case 'CONFIRMED':
      return s.checkIn < today ? 'overdue' : 'confirmed';
  }
}

export type KindStyle = { color: string; icon: string | null; dashed: boolean; tentative: boolean };

// The theme names the option icon 'clock'; render it as a glyph.
const glyph = (icon: string | null): string | null => (icon === 'clock' ? '◷' : icon);

/** Spec 5.3. Colour is never the only signal: every kind carries an icon or a border/fill pattern. */
export function kindStyle(kind: StayKind, colors: Palette): KindStyle {
  const s = colors.status;
  switch (kind) {
    case 'option':
      return { color: s.option.color, icon: glyph(s.option.icon), dashed: false, tentative: true };
    case 'optionExpired':
      return { color: s.attention.color, icon: glyph(s.attention.icon), dashed: false, tentative: true };
    case 'confirmed':
      // The theme has no icon for "waiting"; hollow circle keeps it distinct from colour alone.
      return { color: s.confirmed.color, icon: glyph(s.confirmed.icon) ?? '○', dashed: false, tentative: false };
    case 'overdue':
      return { color: s.attention.color, icon: glyph(s.attention.icon), dashed: false, tentative: false };
    case 'checkedIn':
      return { color: s.checkedIn.color, icon: glyph(s.checkedIn.icon), dashed: false, tentative: false };
    case 'checkedOut':
      return { color: s.checkedOut.color, icon: glyph(s.checkedOut.icon), dashed: true, tentative: false };
    case 'cancelled':
      return { color: s.checkedOut.color, icon: '✕', dashed: true, tentative: false };
  }
}
