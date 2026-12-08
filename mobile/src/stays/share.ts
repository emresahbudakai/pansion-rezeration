import type { TFunction } from 'i18next';

import { formatRange, nightsBetween } from './dates';
import { roomLabel } from './roomLabel';

type ShareInput = {
  pensionName: string;
  locationUrl?: string | null;
  checkIn: string;
  checkOut: string;
  /** A room's own dates, when the booking's rooms do not all share `checkIn`/`checkOut`. */
  rooms: { name: string; guestCount: number; checkIn?: string; checkOut?: string }[];
};

/** Spec 5.7 confirmation message. All rooms in one message; no location sentence without a link. */
export function shareText(p: ShareInput, t: TFunction): string {
  const location = p.locationUrl ? ` ${t('stays.shareLocation', { url: p.locationUrl })}` : '';
  const sameDates = p.rooms.every((r) => (r.checkIn ?? p.checkIn) === p.checkIn && (r.checkOut ?? p.checkOut) === p.checkOut);
  if (!sameDates) {
    // Rooms on different dates: each room says its own dates.
    const rooms = p.rooms
      .map((r) => {
        const checkIn = r.checkIn ?? p.checkIn;
        const checkOut = r.checkOut ?? p.checkOut;
        return t('stays.shareRoomDates', {
          room: roomLabel(r.name),
          count: r.guestCount,
          range: formatRange(checkIn, checkOut),
          nights: nightsBetween(checkIn, checkOut),
        });
      })
      .join('; ');
    return t('stays.shareTemplateRooms', { pension: p.pensionName, rooms, location });
  }
  const rooms = p.rooms.map((r) => t('stays.shareRoom', { room: roomLabel(r.name), count: r.guestCount })).join('; ');
  return t('stays.shareTemplate', {
    pension: p.pensionName,
    range: formatRange(p.checkIn, p.checkOut),
    nights: nightsBetween(p.checkIn, p.checkOut),
    rooms,
    location,
  });
}
