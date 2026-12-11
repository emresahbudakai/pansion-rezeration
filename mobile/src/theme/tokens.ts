import type { TextStyle, ViewStyle } from 'react-native';

import type { Palette } from './colors';

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 18, pill: 999 } as const;

export const type = {
  title: { fontSize: 28, fontWeight: '700' },
  /** An invite code: title size, spread out to read aloud. */
  code: { fontSize: 28, fontWeight: '700', letterSpacing: 4 },
  heading: { fontSize: 20, fontWeight: '700' },
  subheading: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  bodyStrong: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  /** The guest's name on a calendar bar or room box. */
  bar: { fontSize: 13, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '400' },
  small: { fontSize: 11, fontWeight: '600' },
} as const satisfies Record<string, TextStyle>;

export const hit = { min: 44 } as const;

export function elevation(colors: Palette): ViewStyle {
  return {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 2,
  };
}
