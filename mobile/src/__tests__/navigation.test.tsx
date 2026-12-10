import { router, Stack, useNavigationContainerRef } from 'expo-router';
import { act, fireEvent, renderRouter, screen, type RenderRouterResult } from 'expo-router/testing-library';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';

import '@/i18n';
import { notificationTarget, openNotificationHref, type NotificationNavigation } from '@/notifications/notificationTarget';

import { Screen } from '@/ui/Screen';

import * as AppLayout from '../../app/(app)/_layout';
import * as TabsLayout from '../../app/(app)/(tabs)/_layout';
import * as TabStackLayout from '../../app/(app)/(tabs)/(occupancy,today,guests)/_layout';
import * as SettingsLayout from '../../app/(app)/(tabs)/settings/_layout';

// The real layouts with placeholder screens: this checks where each route lives, not what it shows.
jest.mock('@/notifications/useNotificationRouting', () => ({ useNotificationRouting: () => undefined }));

const page = (name: string) => ({ default: () => <Text>{name}</Text> });

// The navigation container, as the notification hook gets it.
let navigation: NotificationNavigation;
function RootLayout() {
  const ref = useNavigationContainerRef();
  useEffect(() => {
    navigation = ref;
  });
  return <Stack screenOptions={{ headerShown: false }} />;
}

const routes = {
  _layout: { default: RootLayout },
  '(app)/_layout': AppLayout,
  '(app)/(tabs)/_layout': TabsLayout,
  '(app)/(tabs)/(occupancy,today,guests)/_layout': TabStackLayout,
  '(app)/(tabs)/(occupancy)/occupancy': page('occupancy-screen'),
  '(app)/(tabs)/(today)/today': page('today-screen'),
  '(app)/(tabs)/(guests)/guests': page('guests-screen'),
  '(app)/(tabs)/(occupancy,today,guests)/stays/[sid]/index': page('stay-screen'),
  '(app)/(tabs)/(occupancy,today,guests)/guests/[gid]': page('guest-screen'),
  '(app)/(tabs)/settings/_layout': SettingsLayout,
  '(app)/(tabs)/settings/index': page('settings-screen'),
  '(app)/(tabs)/settings/pension': page('pension-screen'),
  '(app)/(tabs)/settings/rooms': page('rooms-screen'),
  '(app)/(tabs)/settings/archived-rooms': page('archived-rooms-screen'),
  '(app)/(tabs)/settings/room/[rid]': page('room-screen'),
  '(app)/(tabs)/settings/group/[gid]': page('group-screen'),
  '(app)/(tabs)/settings/team': page('team-screen'),
  '(app)/(tabs)/settings/member/[uid]': page('member-screen'),
  '(app)/(tabs)/settings/personal': page('personal-screen'),
  '(app)/stays/new': page('new-stay-screen'),
  '(app)/stays/[sid]/edit': page('edit-stay-screen'),
  '(app)/settings/room/new': page('new-room-screen'),
};

const go = async (href: string) => {
  await act(async () => router.push(href as never));
};

type State = { routes: { name: string; params?: Record<string, unknown>; state?: State }[] } | undefined;
const child = (state: State, name: string) => state?.routes.find((x) => x.name === name)?.state;
const appState = (r: RenderRouterResult) => child((r.getRouterState() as State)?.routes[0].state, '(app)');
/** Route names in the (app) stack: the tabs, plus any form above them. */
const appStack = (r: RenderRouterResult) => appState(r)?.routes.map((x) => x.name);
/** The routes in one tab's stack, e.g. '(today)'. */
const tabStack = (r: RenderRouterResult, tab: string) => child(child(appState(r), '(tabs)'), tab)?.routes ?? [];

/** Inside a tab, with nothing covering the tabs: the tab bar is visible. */
const expectInTab = (r: RenderRouterResult, tab: string) => {
  expect(r.getSegments().slice(0, 3)).toEqual(['(app)', '(tabs)', tab]);
  expect(appStack(r)).toEqual(['(tabs)']);
};

/** How the native stack presents the screen showing `text` (the nearest screen around it). */
const presentationOf = (text: string) => {
  let node = screen.getByText(text).parent;
  while (node && node.props.stackPresentation === undefined) node = node.parent;
  return node?.props.stackPresentation;
};

/** The native header gets its title as a prop of the header config element. */
const expectHeader = (title: string) =>
  expect(screen.container.queryAll((n) => n.props.title === title).length).toBeGreaterThan(0);

test('stay detail opened from Takvim stays in the Takvim tab, with the tab bar and a back button', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/S1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(occupancy)', 'stays', '[sid]']);
  expect(screen.getByText('stay-screen')).toBeOnTheScreen();
  expectHeader('Rezervasyon');
  expectInTab(r, '(occupancy)');
  expect(presentationOf('stay-screen')).toBe('push');
  await act(async () => router.back());
  expect(r.getPathname()).toBe('/occupancy');
});

test('stay detail opened from Bugün stays in the Bugün tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/today' });
  await go('/stays/S1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  expectInTab(r, '(today)');
});

test('guest detail opened from Misafirler, and a stay from there, stay in the Misafirler tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/guests' });
  await go('/guests/G1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(guests)', 'guests', '[gid]']);
  await go('/stays/S1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(guests)', 'stays', '[sid]']);
  expectInTab(r, '(guests)');
});

test('settings pages open inside the Ayarlar tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/settings' });
  await go('/settings/team');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', 'settings', 'team']);
  expectHeader('Ekip');
  expectInTab(r, 'settings');
  await go('/settings/room/r-1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', 'settings', 'room', '[rid]']);
});

test('forms open above the tabs as full-screen modals, not inside a tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/new?roomId=r-1');
  expect(r.getSegments()).toEqual(['(app)', 'stays', 'new']);
  expect(screen.getByText('new-stay-screen')).toBeOnTheScreen();
  expectHeader('Yeni rezervasyon');
  expect(appStack(r)).toEqual(['(tabs)', 'stays/new']);
  expect(presentationOf('new-stay-screen')).toBe('fullScreenModal');
  await act(async () => router.back());
  expect(r.getPathname()).toBe('/occupancy');

  await go('/stays/S1');
  await go('/stays/S1/edit');
  expect(r.getSegments()).toEqual(['(app)', 'stays', '[sid]', 'edit']);
  expect(presentationOf('edit-stay-screen')).toBe('fullScreenModal');
  await act(async () => router.back());
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(occupancy)', 'stays', '[sid]']);

  await go('/settings/room/new');
  expect(r.getSegments()).toEqual(['(app)', 'settings', 'room', 'new']);
  expect(presentationOf('new-room-screen')).toBe('fullScreenModal');
});

test('closing the new-stay form and opening the saved stay stays in the tab the form came from', async () => {
  const r = await renderRouter(routes, { initialUrl: '/today' });
  await go('/stays/new');
  // What the form does on success.
  await act(async () => {
    router.dismiss();
    router.push('/stays/S9');
  });
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  expect(appStack(r)).toEqual(['(tabs)']);
});

test('a deep link naming the tab opens the stay there on a cold start, with that tab beneath it', async () => {
  const r = await renderRouter(routes, { initialUrl: '/(today)/stays/S1' });
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  await act(async () => router.back());
  expect(r.getPathname()).toBe('/today');
});

const stayTap = notificationTarget({ type: 'OPTION_EXPIRED', pensionId: 'A', stayId: 'S7' }, [{ pensionId: 'A' }]);
const eveningTap = notificationTarget({ type: 'EVENING', pensionId: 'A' }, [{ pensionId: 'A' }]);
const morningTap = notificationTarget({ type: 'MORNING', pensionId: 'A' }, [{ pensionId: 'A' }]);
/** Bugün's stack holds only its own first screen, showing `section`. */
const expectTodayRootOnly = (r: RenderRouterResult, section: string) => {
  expect(tabStack(r, '(today)').map((x) => x.name)).toEqual(['today']);
  expect(tabStack(r, '(today)')[0].params?.section).toBe(section);
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'today']);
};
/** A tap as the hook handles it. */
const open = async (href: string | undefined) => {
  await act(async () => openNotificationHref(router, navigation, href ?? ''));
};

test('a stay notification right after start opens the stay in Bugün, with Bugün beneath it', async () => {
  // The app always starts on Takvim; the tap is handled once the tabs are up.
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await open(stayTap?.href);
  expectInTab(r, '(today)');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  await act(async () => router.back());
  expect(r.getPathname()).toBe('/today');
});

test('an evening notification opens Bugün on the departures part from a detail screen in another tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/S2');
  await open(eveningTap?.href);
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'today']);
  expect(r.getSearchParams().section).toBe('departures');
});

test('a notification tapped while a form is open closes the form instead of opening a second set of tabs', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/new');
  await open(stayTap?.href);
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  expect(appStack(r)).toEqual(['(tabs)']);
});

test('repeated Bugün notifications reuse the one Bugün screen instead of piling up copies', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await open(morningTap?.href);
  expectTodayRootOnly(r, 'arrivals');
  await open(eveningTap?.href);
  expectTodayRootOnly(r, 'departures');
  await open(morningTap?.href);
  expectTodayRootOnly(r, 'arrivals');
});

test('a Bugün notification while a stay is open in Bugün goes back to the Bugün screen', async () => {
  const r = await renderRouter(routes, { initialUrl: '/today' });
  await go('/stays/S1');
  await go('/guests/G1');
  await open(eveningTap?.href);
  expectTodayRootOnly(r, 'departures');
  await open(morningTap?.href);
  expectTodayRootOnly(r, 'arrivals');
});

test('a Bugün notification from another tab, with a stay left open in Bugün, also ends on the Bugün screen', async () => {
  const r = await renderRouter(routes, { initialUrl: '/today' });
  await go('/stays/S1');
  await go('/occupancy');
  await open(eveningTap?.href);
  expectTodayRootOnly(r, 'departures');
});

test('a Bugün notification while a form is open closes the form and shows Bugün', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/new');
  await open(morningTap?.href);
  expectTodayRootOnly(r, 'arrivals');
  expect(appStack(r)).toEqual(['(tabs)']);
});

/** Taps a tab in the tab bar. The stack pops to its first screen a frame later (fake timers). */
const tapTab = async (label: string) => {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
    await jest.advanceTimersByTimeAsync(50);
  });
};

test('switching tabs keeps each tab where it was; tapping the active tab again goes to its first screen', async () => {
  const r = await renderRouter(routes, { initialUrl: '/settings' });
  await go('/settings/pension');
  await tapTab('Takvim');
  expect(r.getPathname()).toBe('/occupancy');
  await tapTab('Ayarlar');
  expect(r.getPathname()).toBe('/settings/pension');
  await tapTab('Ayarlar');
  expect(r.getPathname()).toBe('/settings');
  expect(tabStack(r, 'settings').map((x) => x.name)).toEqual(['index']);
});

test('tapping the active Takvim tab with a stay open goes back to the occupancy screen', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/S1');
  await tapTab('Bugün');
  await tapTab('Takvim');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(occupancy)', 'stays', '[sid]']);
  await tapTab('Takvim');
  expect(r.getPathname()).toBe('/occupancy');
  expect(tabStack(r, '(occupancy)').map((x) => x.name)).toEqual(['occupancy']);
});

test('a stay inside a tab gets no system-bar padding and starts right under its header', async () => {
  await renderRouter(
    { ...routes, '(app)/(tabs)/(occupancy,today,guests)/stays/[sid]/index': { default: () => <Screen scroll>{null}</Screen> } },
    { initialUrl: '/occupancy' },
  );
  await go('/stays/S1');
  expect(screen.getByTestId('screen').props.edges).toMatchObject({ top: 'off', bottom: 'off' });
  expect(StyleSheet.flatten(screen.getByTestId('screen-content').props.style).paddingTop).toBe(4);
});

test('the tab bar keeps 8 dp between its labels and the system buttons', async () => {
  await renderRouter(routes, { initialUrl: '/occupancy' });
  let node = screen.getByText('Takvim').parent;
  while (node && StyleSheet.flatten(node.props.style)?.height === undefined) node = node.parent;
  const { height, paddingBottom } = StyleSheet.flatten(node?.props.style);
  expect(Number(height) - Number(paddingBottom)).toBe(49);
  expect(paddingBottom).toBeGreaterThanOrEqual(8);
});
