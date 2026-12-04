import type { components } from '@/api/schema';

import { nightsBetween } from './dates';

export type OccupancyStay = components['schemas']['OccupancyStay'];

export type Bar = {
  stayId: string;
  startCol: number;
  span: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
  stay: OccupancyStay;
};

/**
 * Places each stay on the week grid, per room. Ranges are half-open: check-in day `d`, check-out `d+2` covers
 * two columns, and the check-out day is free for the next guest. Cancelled stays are skipped; stays that run
 * outside the window are clipped and flagged.
 */
export function layoutBars(stays: OccupancyStay[], from: string, days: number): Map<string, Bar[]> {
  const result = new Map<string, Bar[]>();
  for (const stay of stays) {
    if (stay.status === 'CANCELLED') continue;
    const rawStart = nightsBetween(from, stay.checkIn);
    const rawEnd = nightsBetween(from, stay.checkOut);
    const startCol = Math.max(0, rawStart);
    const endCol = Math.min(days, rawEnd);
    if (endCol <= startCol) continue;
    const bar: Bar = {
      stayId: stay.stayId,
      startCol,
      span: endCol - startCol,
      continuesBefore: rawStart < 0,
      continuesAfter: rawEnd > days,
      stay,
    };
    const list = result.get(stay.roomId);
    if (list) list.push(bar);
    else result.set(stay.roomId, [bar]);
  }
  for (const list of result.values()) list.sort((a, b) => a.startCol - b.startCol);
  return result;
}
