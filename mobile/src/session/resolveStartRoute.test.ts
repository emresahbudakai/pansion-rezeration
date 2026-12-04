import type { components } from '@/api/schema';

import { resolveStartRoute, type StartState } from './resolveStartRoute';

type Membership = components['schemas']['MembershipView'];

const m = (id: string): Membership => ({
  pensionId: id,
  pensionName: `Pansiyon ${id}`,
  role: 'OWNER',
  notificationsEnabled: true,
});

const base: StartState = { versionOk: true, signedIn: true, memberships: [m('a')], activePensionId: null };

test('old version wins over everything', () => {
  expect(resolveStartRoute({ ...base, versionOk: false, signedIn: false })).toBe('/update-required');
});

test('unknown version does not block', () => {
  expect(resolveStartRoute({ ...base, versionOk: 'unknown' })).toBe('/occupancy');
});

test('signed out → sign-in', () => {
  expect(resolveStartRoute({ ...base, signedIn: false, memberships: null })).toBe('/sign-in');
});

test('memberships not loaded → loading', () => {
  expect(resolveStartRoute({ ...base, memberships: null })).toBe('loading');
});

test('no memberships → onboarding', () => {
  expect(resolveStartRoute({ ...base, memberships: [] })).toBe('/onboarding');
});

test('single membership is chosen automatically', () => {
  expect(resolveStartRoute(base)).toBe('/occupancy');
});

test('several memberships, none remembered → choose-pension', () => {
  expect(resolveStartRoute({ ...base, memberships: [m('a'), m('b')] })).toBe('/choose-pension');
});

test('remembered pension no longer a membership → choose-pension', () => {
  expect(resolveStartRoute({ ...base, memberships: [m('a'), m('b')], activePensionId: 'gone' })).toBe('/choose-pension');
});

test('remembered pension gone and one left → occupancy with that one', () => {
  expect(resolveStartRoute({ ...base, memberships: [m('a')], activePensionId: 'gone' })).toBe('/occupancy');
});

test('remembered pension among several → occupancy', () => {
  expect(resolveStartRoute({ ...base, memberships: [m('a'), m('b')], activePensionId: 'b' })).toBe('/occupancy');
});
