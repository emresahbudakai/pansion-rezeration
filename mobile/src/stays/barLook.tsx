import type { ViewStyle } from 'react-native';

import type { Palette } from '@/theme/colors';
import { FILL } from '@/ui/StatusBadge';

import { kindStyle, type StayKind } from './visual';

const DASH_WIDTH = 1.5;

type BarLook = { icon: string | null; textColor: string; box: ViewStyle };

/** How a stay is painted. The grid's bars, the day's room boxes and the legend all use it, so the legend shows the real thing. */
export function barLook(kind: StayKind, colors: Palette): BarLook {
  // Checked-out (and cancelled) stays are only a thin outline with muted text.
  if (kind === 'checkedOut' || kind === 'cancelled') {
    return {
      icon: null,
      textColor: colors.textMuted,
      box: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.textMuted },
    };
  }
  const { fill, onFill } = colors.status[FILL[kind]];
  const style = kindStyle(kind, colors);
  return {
    // Waiting reads from its pale fill, an option from its dashed edge; the rest carry a symbol.
    icon: kind === 'confirmed' || kind === 'option' ? null : style.icon,
    textColor: onFill,
    box: {
      backgroundColor: fill,
      ...(style.tentative ? { borderWidth: DASH_WIDTH, borderColor: onFill, borderStyle: 'dashed' } : null),
    },
  };
}
