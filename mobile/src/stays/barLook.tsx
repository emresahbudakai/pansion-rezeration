import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { Palette } from '@/theme/colors';
import { FILL } from '@/ui/StatusBadge';

import { kindStyle, type StayKind } from './visual';

const BAR_BORDER = 1.5;
const STRIPE_COUNT = 60;
const STRIPE_STEP = 8;

type BarLook = { icon: string | null; textColor: string; striped: boolean; box: ViewStyle };

/** How a stay's bar is painted. The grid and its legend both use it, so the legend always shows the real bar. */
export function barLook(kind: StayKind, colors: Palette): BarLook {
  const style = kindStyle(kind, colors);
  const { fill, onFill } = colors.status[FILL[kind]];
  // Checked-out (and cancelled) stays are only an outline: transparent, dashed edge, muted text.
  const faded = kind === 'checkedOut' || kind === 'cancelled';
  return {
    icon: style.icon,
    textColor: faded ? colors.textMuted : onFill,
    striped: style.striped,
    box: {
      backgroundColor: faded ? 'transparent' : fill,
      ...(faded || style.striped
        ? { borderWidth: BAR_BORDER, borderColor: style.color, borderStyle: faded ? 'dashed' : 'solid' }
        : null),
    },
  };
}

/** Thin vertical stripes behind the text (spec 5.3 "çizgili desen"); clipped by the bar's overflow. */
export function Stripes({ color }: { color: string }) {
  return (
    <View testID="stripes" pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.stripes}>
      {Array.from({ length: STRIPE_COUNT }, (_, i) => (
        <View key={i} style={[styles.stripe, { left: i * STRIPE_STEP, backgroundColor: color }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stripes: StyleSheet.absoluteFill,
  stripe: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.2 },
});
