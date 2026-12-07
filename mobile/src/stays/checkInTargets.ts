import type { components } from '@/api/schema';

type Status = components['schemas']['StayDto']['status'];

/** Whether "Geldi" applies: CONFIRMED or OPTION that has begun by `today` (same rule as the backend). */
export const canCheckIn = (status: Status, checkIn: string, today: string): boolean =>
  (status === 'CONFIRMED' || status === 'OPTION') && checkIn <= today;

/** Rooms "Geldi" can check in: CONFIRMED or OPTION that have begun by `today` (same rule as the backend). */
export function checkInTargets(
  rooms: { stayId: string; roomName: string; status: Status; checkIn: string }[],
  today: string,
): { stayId: string; roomName: string }[] {
  return rooms
    .filter((r) => canCheckIn(r.status, r.checkIn, today))
    .map(({ stayId, roomName }) => ({ stayId, roomName }));
}
