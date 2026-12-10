import { router } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import * as AppLayout from '../../app/(app)/_layout';
import * as RootLayout from '../../app/_layout';

// The real root and (app) layouts with placeholder screens; only the server is fake.
const member = (id: string) => ({ pensionId: id, pensionName: id, role: 'EDITOR', notificationsEnabled: true });
let mockMemberships: unknown[] = [];
let mockPensionMissing: () => void = () => {};
jest.mock('@/api/client', () => ({
  setSessionExpiredHandler: jest.fn(),
  setPensionMissingHandler: (handler: () => void) => {
    mockPensionMissing = handler;
  },
  api: {
    GET: jest.fn(async (path: string) => ({
      data: path === '/api/me' ? { id: 'u1', name: 'Test', memberships: mockMemberships } : { minSupportedVersion: '1.0.0' },
      response: { ok: true },
    })),
  },
}));
jest.mock('@/auth/tokenStore', () => ({ tokenStore: { load: jest.fn(async () => ({ accessToken: 'a' })) } }));
jest.mock('@/auth/google', () => ({}));
jest.mock('@/guests/searchHistory', () => ({ clearHistory: jest.fn(async () => {}) }));
jest.mock('@/notifications/push', () => ({ registerPush: jest.fn(async () => {}), configureNotificationHandler: jest.fn() }));
jest.mock('@/notifications/useNotificationRouting', () => ({ useNotificationRouting: () => undefined }));
jest.mock('@/theme/themePreference', () => ({ loadThemePreference: async () => 'system', applyThemePreference: () => {} }));
jest.mock('@/ui/OfflineBanner', () => ({ OfflineBanner: () => null }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock'));
let mockRemembered: string | null = null;
jest.mock('@/session/activePension', () => ({
  activePension: {
    get: async () => mockRemembered,
    set: async (id: string) => {
      mockRemembered = id;
    },
    clear: async () => {
      mockRemembered = null;
    },
  },
}));

const page = (name: string) => ({ default: () => <Text>{name}</Text> });
const routes = {
  _layout: RootLayout,
  'onboarding/index': page('onboarding-screen'),
  'onboarding/create': page('create-screen'),
  'onboarding/join': page('join-screen'),
  'setup/index': page('setup-screen'),
  'choose-pension': page('choose-screen'),
  '(app)/_layout': AppLayout,
  '(app)/(tabs)/occupancy': page('occupancy-screen'),
  '(app)/stays/new': page('new-stay-screen'),
};

test.each([
  ['no pension left', [], 'onboarding-screen'],
  ['one pension left', [member('p2')], 'choose-screen'],
])('removed while a form is open, %s: every app screen closes and the notice shows', async (_name, left, target) => {
  mockRemembered = 'p1';
  mockMemberships = [member('p1'), ...left];
  await renderRouter(routes, { initialUrl: '/occupancy' });
  expect(await screen.findByText('occupancy-screen')).toBeOnTheScreen();
  await act(async () => router.push('/stays/new' as never));
  expect(screen.getByText('new-stay-screen')).toBeOnTheScreen();

  mockMemberships = left;
  await act(async () => mockPensionMissing());

  expect(await screen.findByText('Erişiminiz kaldırıldı')).toBeOnTheScreen();
  expect(screen.getByText(target, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('new-stay-screen', { includeHiddenElements: true })).toBeNull();
  expect(screen.queryByText('occupancy-screen', { includeHiddenElements: true })).toBeNull();
});
