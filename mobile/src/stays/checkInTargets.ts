import type { components } from '@/api/schema';

type Status = components['schemas']['StayDto']['status'];

/** Rooms "Geldi" can check in: CONFIRMED or OPTION that have begun by `today` (same rule as the backend). */
export function checkInTargets(
  rooms: { stayId: string; roomName: string; status: Status; checkIn: string }[],
  today: string,
): { stayId: string; roomName: string }[] {
  return rooms
    .filter((r) => (r.status === 'CONFIRMED' || r.status === 'OPTION') && r.checkIn <= today)
    .map(({ stayId, roomName }) => ({ stayId, roomName }));
}
