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

/** The parts of the root navigation state read here (root stack > (app) > (tabs) > one stack per tab). */
type NavState = { key?: string; index?: number; routes: { name: string; state?: NavState }[] } | undefined;
const focused = (state: NavState) => state?.routes[state.index ?? state.routes.length - 1];
const child = (state: NavState, name: string) => state?.routes.find((r) => r.name === name)?.state;

/** The navigation container: its current state, and dispatch for an action addressed to one navigator. */
export type NotificationNavigation = {
  getRootState: () => unknown;
  dispatch: (action: { type: 'POP_TO_TOP'; target: string }) => void;
};

/**
 * Opens a notification's screen from wherever the app is.
 * - A form above the tabs is closed first: pushed from there, the link would open a second copy of the tabs.
 * - Bugün itself ('/today?section=…'): the one Bugün screen is reused, it applies a new section itself.
 *   `navigate` reuses it when it is on top of Bugün's stack, so a stay left open in Bugün is closed first.
 *   That pop is addressed to Bugün's stack, so it also works while another tab is open (an untargeted
 *   pop such as `router.dismissAll()` would hit the stack open at the tap).
 * - A stay: pushed in Bugün. The anchor keeps the Bugün screen beneath, also when that tab was never opened.
 */
export function openNotificationHref(router: ImperativeRouter, navigation: NotificationNavigation, href: string): void {
  // Expo Router wraps the root layout's stack in a '__root' route.
  const app = child(focused(navigation.getRootState() as NavState)?.state, '(app)');
  if (app && focused(app)?.name !== '(tabs)') router.dismissAll();
  if (!href.startsWith('/today')) {
    router.push(href as Href, { withAnchor: true });
    return;
  }
  const today = child(child(app, '(tabs)'), '(today)');
  if (today?.key && today.routes.length > 1) navigation.dispatch({ type: 'POP_TO_TOP', target: today.key });
  // A fresh `n` per tap: the same section twice in a row still re-forces the segment after a manual switch.
  router.navigate(`${href}&n=${Date.now()}` as Href);
}
