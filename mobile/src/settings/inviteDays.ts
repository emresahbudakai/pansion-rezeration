const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days until an invite expires, rounded up so a code with hours left still reads "1 gün". */
export function inviteDaysLeft(expiresAt: string, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((new Date(expiresAt).getTime() - now) / DAY_MS));
}
