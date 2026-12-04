import createClient from 'openapi-fetch';

import { tokenStore } from '../auth/tokenStore';
import { createAuthFetch } from './authFetch';
import type { paths } from './schema';

export const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? '';

let sessionExpiredHandler: () => void = () => {};

/** The auth layer registers what happens when the refresh token is rejected (e.g. go to sign-in). */
export function setSessionExpiredHandler(handler: () => void): void {
  sessionExpiredHandler = handler;
}

export const authFetch = createAuthFetch({
  baseFetch: (input, init) => fetch(input, init),
  store: tokenStore,
  baseUrl,
  onSessionExpired: () => sessionExpiredHandler(),
});

export const api = createClient<paths>({ baseUrl, fetch: authFetch });
