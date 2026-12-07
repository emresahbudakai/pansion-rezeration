import { router, Stack } from 'expo-router';
import { act, renderRouter, screen, type RenderRouterResult } from 'expo-router/testing-library';
import { Text } from 'react-native';

import '@/i18n';
import { notificationTarget, openNotificationHref } from '@/notifications/notificationTarget';

import * as AppLayout from '../../app/(app)/_layout';
import * as TabsLayout from '../../app/(app)/(tabs)/_layout';
import * as TabStackLayout from '../../app/(app)/(tabs)/(occupancy,today,guests)/_layout';
import * as SettingsLayout from '../../app/(app)/(tabs)/settings/_layout';

// The real layouts with placeholder screens: this checks where each route lives, not what it shows.
jest.mock('@/notifications/useNotificationRouting', () => ({ useNotificationRouting: () => undefined }));

const page = (name: string) => ({ default: () => <Text>{name}</Text> });

const routes = {
  _layout: { default: () => <Stack screenOptions={{ headerShown: false }} /> },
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

/** Route names in the (app) stack: the tabs, plus any form above them. */
type State = { routes: { name: string; state?: State }[] } | undefined;
const appStack = (r: RenderRouterResult) => {
  const root = (r.getRouterState() as State)?.routes[0].state;
  const app = root?.routes.find((x) => x.name === '(app)')?.state;
  return app?.routes.map((x) => x.name);
};

/** The native header gets its title as a prop of the header config element. */
const expectHeader = (title: string) =>
  expect(screen.container.queryAll((n) => n.props.title === title).length).toBeGreaterThan(0);

/** The tab bar is drawn by the tabs navigator: its four labels are on screen. */
const expectTabBar = () => {
  for (const label of ['Doluluk', 'Bugün', 'Misafirler', 'Ayarlar']) expect(screen.getByText(label)).toBeOnTheScreen();
};

test('stay detail opened from Doluluk stays in the Doluluk tab, with the tab bar and a back button', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/S1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(occupancy)', 'stays', '[sid]']);
  expect(screen.getByText('stay-screen')).toBeOnTheScreen();
  expectHeader('Rezervasyon');
  expectTabBar();
  await act(async () => router.back());
  expect(r.getPathname()).toBe('/occupancy');
});

test('stay detail opened from Bugün stays in the Bugün tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/today' });
  await go('/stays/S1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  expectTabBar();
});

test('guest detail opened from Misafirler, and a stay from there, stay in the Misafirler tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/guests' });
  await go('/guests/G1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(guests)', 'guests', '[gid]']);
  await go('/stays/S1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(guests)', 'stays', '[sid]']);
  expectTabBar();
});

test('settings pages open inside the Ayarlar tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/settings' });
  await go('/settings/team');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', 'settings', 'team']);
  expectHeader('Ekip');
  expectTabBar();
  await go('/settings/room/r-1');
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', 'settings', 'room', '[rid]']);
});

test('forms open above the tabs, not inside a tab', async () => {
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await go('/stays/new?roomId=r-1');
  expect(r.getSegments()).toEqual(['(app)', 'stays', 'new']);
  expect(screen.getByText('new-stay-screen')).toBeOnTheScreen();
  expectHeader('Yeni rezervasyon');
  await act(async () => router.back());
  expect(r.getPathname()).toBe('/occupancy');

  await go('/stays/S1');
  await go('/stays/S1/edit');
  expect(r.getSegments()).toEqual(['(app)', 'stays', '[sid]', 'edit']);
  await act(async () => router.back());
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(occupancy)', 'stays', '[sid]']);

  await go('/settings/room/new');
  expect(r.getSegments()).toEqual(['(app)', 'settings', 'room', 'new']);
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
const open = async (href: string | undefined, inForm = false) => {
  await act(async () => openNotificationHref(router, inForm, href ?? ''));
};

test('a stay notification right after start opens the stay in Bugün, with Bugün beneath it', async () => {
  // The app always starts on Doluluk; the tap is handled once the tabs are up.
  const r = await renderRouter(routes, { initialUrl: '/occupancy' });
  await open(stayTap?.href);
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  expectTabBar();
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
  await open(stayTap?.href, true);
  expect(r.getSegments()).toEqual(['(app)', '(tabs)', '(today)', 'stays', '[sid]']);
  expect(appStack(r)).toEqual(['(tabs)']);
});
