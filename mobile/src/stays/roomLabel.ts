import i18n from '@/i18n';

const NUMBERED = /^[A-Za-zÇĞİÖŞÜçğıöşü]?\d+[A-Za-zÇĞİÖŞÜçğıöşü]?$/;

/** Same rule as the backend's RoomLabels.label: bare numbers/codes ("101", "A3") read "Oda 101"; other names stay. */
export function roomLabel(name: string): string {
  const trimmed = name.trim();
  return NUMBERED.test(trimmed) ? `Oda ${trimmed}` : trimmed;
}

export function bedsLabel(beds: number): string {
  return i18n.t('rooms.beds', { count: beds });
}
