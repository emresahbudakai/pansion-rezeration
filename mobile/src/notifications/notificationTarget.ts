export type NotificationTarget = { pensionId: string; href: string };

/** Maps a push notification's data to the screen it opens; null when it cannot or must not be opened. */
export function notificationTarget(
  data: Record<string, unknown>,
  memberships: { pensionId: string }[],
): NotificationTarget | null {
  const { type, pensionId, stayId } = data;
  if (typeof pensionId !== 'string' || !memberships.some((m) => m.pensionId === pensionId)) return null;
  switch (type) {
    case 'MORNING':
      return { pensionId, href: '/today?section=arrivals' };
    case 'EVENING':
    case 'UNPAID':
      return { pensionId, href: '/today?section=departures' };
    case 'OPTION_EXPIRED':
      return typeof stayId === 'string' && stayId ? { pensionId, href: `/stays/${stayId}` } : null;
    default:
      return null;
  }
}
