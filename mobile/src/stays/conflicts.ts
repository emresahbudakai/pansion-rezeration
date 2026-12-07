import type { TFunction } from 'i18next';

import type { Problem } from '@/api/errors';

import { dayIn, formatDayLocative, formatDayMonth, timeIn } from './dates';
import { roomLabel } from './roomLabel';

/** 'Fatma Yılmaz' -> 'Fatma Y.'; a single name stays as it is. */
export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? '';
  return `${parts[0]} ${Array.from(parts[parts.length - 1])[0].toLocaleUpperCase('tr-TR')}.`;
}

/** STAY_CONFLICT: one line per blocking stay, then the free rooms (no line when there are none). */
export function conflictLines(problem: Problem, t: TFunction, wantedCheckIn?: string): string[] {
  const lines = (problem.conflicts ?? []).map((c) =>
    t('stays.conflictLine', {
      room: roomLabel(c.roomName),
      // first clashing night: the blocker may have started before the range the user asked for
      date: formatDayLocative(wantedCheckIn && wantedCheckIn > c.checkIn ? wantedCheckIn : c.checkIn),
      guest: shortName(c.guestName),
    }),
  );
  const free = problem.freeRooms ?? [];
  if (free.length > 0) {
    lines.push(t('stays.freeRooms', { rooms: free.map((r) => roomLabel(r.name)).join(', ') }));
  }
  return lines;
}

/** OPTION_HELD: who holds the range with an option, and until when (pension time). */
export function optionHeldLines(problem: Problem, t: TFunction, timeZone: string): string[] {
  const options = problem.options ?? [];
  return options.map((o) => {
    const until = `${formatDayMonth(dayIn(o.optionExpiresAt, timeZone))} ${timeIn(o.optionExpiresAt, timeZone)}`;
    return options.length > 1
      ? t('stays.optionHeldRoom', { room: roomLabel(o.roomName), guest: o.guestName, until })
      : t('stays.optionHeld', { guest: o.guestName, until });
  });
}
