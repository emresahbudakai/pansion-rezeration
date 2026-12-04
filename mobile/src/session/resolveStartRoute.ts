import type { components } from '@/api/schema';

export type MembershipView = components['schemas']['MembershipView'];

export type StartState = {
  versionOk: boolean | 'unknown';
  signedIn: boolean;
  memberships: MembershipView[] | null;
  activePensionId: string | null;
};

export type StartRoute = '/update-required' | '/sign-in' | '/onboarding' | '/choose-pension' | '/occupancy' | 'loading';

export function resolveStartRoute(s: StartState): StartRoute {
  if (s.versionOk === false) return '/update-required';
  if (!s.signedIn) return '/sign-in';
  if (s.memberships === null) return 'loading';
  if (s.memberships.length === 0) return '/onboarding';
  if (s.activePensionId && s.memberships.some((m) => m.pensionId === s.activePensionId)) return '/occupancy';
  return s.memberships.length === 1 ? '/occupancy' : '/choose-pension';
}
