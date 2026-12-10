import createClient from 'openapi-fetch';

import { tokenStore } from '../auth/tokenStore';
import { createAuthFetch } from './authFetch';
import type { paths } from './schema';

export const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? '';

/** A request with no response by then is aborted; authFetch turns the abort into networkError(). */
export const REQUEST_TIMEOUT_MS = 20_000;

// AbortController + setTimeout instead of AbortSignal.timeout: not documented as available on Hermes.
async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let sessionExpiredHandler: () => void = () => {};

/** The auth layer registers what happens when the refresh token is rejected (e.g. go to sign-in). */
export function setSessionExpiredHandler(handler: () => void): void {
  sessionExpiredHandler = handler;
}

let pensionMissingHandler: () => void = () => {};

/** The auth layer registers what happens on a 404 inside a pension: a missing record, or the user is no longer a member. */
export function setPensionMissingHandler(handler: () => void): void {
  pensionMissingHandler = handler;
}

export const authFetch = createAuthFetch({
  baseFetch: fetchWithTimeout,
  store: tokenStore,
  baseUrl,
  onSessionExpired: () => sessionExpiredHandler(),
});

export const api = createClient<paths>({
  baseUrl,
  fetch: async (req) => {
    const res = await authFetch(req);
    if (res.status === 404 && req.url.includes('/api/pensions/')) pensionMissingHandler();
    return res;
  },
});
