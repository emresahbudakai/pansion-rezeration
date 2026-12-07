import type { TFunction } from 'i18next';

import { formatRange, nightsBetween } from './dates';
import { roomLabel } from './roomLabel';

type ShareInput = {
  pensionName: string;
  locationUrl?: string | null;
  checkIn: string;
  checkOut: string;
  rooms: { name: string; guestCount: number }[];
};

/** Spec 5.7 confirmation message. All rooms in one message; no location sentence without a link. */
export function shareText(p: ShareInput, t: TFunction): string {
  const rooms = p.rooms.map((r) => t('stays.shareRoom', { room: roomLabel(r.name), count: r.guestCount })).join('; ');
  const location = p.locationUrl ? ` ${t('stays.shareLocation', { url: p.locationUrl })}` : '';
  return t('stays.shareTemplate', {
    pension: p.pensionName,
    range: formatRange(p.checkIn, p.checkOut),
    nights: nightsBetween(p.checkIn, p.checkOut),
    rooms,
    location,
  });
}
