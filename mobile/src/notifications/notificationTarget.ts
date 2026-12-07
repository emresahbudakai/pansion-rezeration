import type { Href, ImperativeRouter } from 'expo-router';

export type NotificationTarget = { pensionId: string; href: string };

/**
 * Maps a push notification's data to the screen it opens; null when it cannot or must not be opened.
 * A stay opens in the Bugün tab (named in the link: the stay screen exists in three tabs), where expired
 * options are listed.
 */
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
      return typeof stayId === 'string' && stayId ? { pensionId, href: `/(today)/stays/${stayId}` } : null;
    default:
      return null;
  }
}

/**
 * Opens a notification's screen from wherever the app is. A form above the tabs is closed first: pushed
 * from there, the link would open a second copy of the tabs over it. The anchor keeps the tab's first
 * screen beneath, so back from the stay leads to Bugün even when that tab was never opened.
 */
export function openNotificationHref(router: ImperativeRouter, inForm: boolean, href: string): void {
  if (inForm) router.dismissAll();
  router.push(href as Href, { withAnchor: true });
}
