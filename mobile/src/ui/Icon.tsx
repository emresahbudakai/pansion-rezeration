import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { useTheme } from '@/theme/useTheme';

type IonName = ComponentProps<typeof Ionicons>['name'];

// One icon family (Ionicons), fixed names: screens never pick raw glyphs, so the look stays consistent.
const GLYPHS = {
  occupancy: 'calendar-outline',
  today: 'sunny-outline',
  goToday: 'today-outline',
  viewRows: 'reorder-four-outline',
  viewBoxes: 'grid-outline',
  guests: 'people-outline',
  settings: 'settings-outline',
  add: 'add',
  book: 'add-circle-outline',
  remove: 'remove',
  call: 'call-outline',
  whatsapp: 'logo-whatsapp',
  share: 'share-outline',
  back: 'arrow-back',
  chevronRight: 'chevron-forward',
  chevronLeft: 'chevron-back',
  close: 'close',
  search: 'search',
  history: 'time-outline',
  edit: 'create-outline',
  checkmark: 'checkmark',
  arrived: 'checkmark-circle-outline',
  cash: 'cash-outline',
  details: 'document-text-outline',
} as const satisfies Record<string, IonName>;

export type IconName = keyof typeof GLYPHS;

type Props = { name: IconName; size?: number; color?: string };

/** Decorative: the pressable around it carries the accessibility label. */
export function Icon({ name, size = 22, color }: Props) {
  const { colors } = useTheme();
  return <Ionicons name={GLYPHS[name]} size={size} color={color ?? colors.text} importantForAccessibility="no" />;
}
