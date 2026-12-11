import type { QueryClient } from '@tanstack/react-query';

export const occupancyKey = (pid: string, from: string) => ['occupancy', pid, from] as const;
export const todayKey = (pid: string) => ['today', pid] as const;
export const stayKey = (pid: string, sid: string) => ['stay', pid, sid] as const;
export const guestKey = (pid: string, gid: string) => ['guest', pid, gid] as const;
export const guestListKey = (pid: string) => ['guest-list', pid] as const;
export const guestSearchKey = (pid: string, q: string) => ['guest-search', pid, q] as const;

/** Occupancy, availability, Today, every stay and every guest query of the pension. */
export async function invalidateStays(qc: QueryClient, pid: string): Promise<void> {
  await Promise.all(
    ['occupancy', 'today', 'stay', 'guest', 'guest-list', 'guest-search', 'availability'].map((root) =>
      qc.invalidateQueries({ queryKey: [root, pid] }),
    ),
  );
}
