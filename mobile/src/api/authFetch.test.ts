import createClient from 'openapi-fetch';

import type { Tokens } from '../auth/tokenStore';
import { createAuthFetch } from './authFetch';
import { ApiError, unwrap } from './errors';
import type { paths } from './schema';

const BASE = 'http://api.test';
const NOW = Date.parse('2026-01-01T12:00:00Z');

function tokens(access: string, refresh: string, expiresInMs = 15 * 60_000): Tokens {
  return {
    accessToken: access,
    refreshToken: refresh,
    accessExpiresAt: new Date(NOW + expiresInMs).toISOString(),
  };
}

function memoryStore(initial: Tokens | null) {
  let current = initial;
  return {
    load: jest.fn(async () => current),
    save: jest.fn(async (t: Tokens) => {
      current = t;
    }),
    clear: jest.fn(async () => {
      current = null;
    }),
    get current() {
      return current;
    },
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const isRefresh = (req: Request) => req.url === `${BASE}/api/auth/refresh`;

function setup(
  handler: (req: Request) => Response | Promise<Response>,
  initial: Tokens | null = tokens('old', 'r1'),
) {
  const calls: Request[] = [];
  const baseFetch = jest.fn(async (input: RequestInfo | URL) => {
    const req = input as Request;
    calls.push(req.clone());
    return handler(req);
  }) as unknown as typeof fetch;
  const store = memoryStore(initial);
  const onSessionExpired = jest.fn();
  const authFetch = createAuthFetch({
    baseFetch,
    store,
    baseUrl: BASE,
    onSessionExpired,
    now: () => NOW,
  });
  return { authFetch, calls, store, onSessionExpired, baseFetch };
}

const get = (path = '/api/me') => new Request(`${BASE}${path}`);

test('adds bearer header when tokens exist', async () => {
  const { authFetch, calls } = setup(() => json(200, {}));
  const res = await authFetch(get());
  expect(res.status).toBe(200);
  expect(calls).toHaveLength(1);
  expect(calls[0].headers.get('Authorization')).toBe('Bearer old');
});

test('sends no Authorization header without tokens', async () => {
  const { authFetch, calls } = setup(() => json(200, {}), null);
  await authFetch(get());
  expect(calls[0].headers.get('Authorization')).toBeNull();
});

test('concurrent401sShareOneRefresh', async () => {
  const { authFetch, calls, store } = setup(async (req) => {
    if (isRefresh(req)) {
      await new Promise((r) => setTimeout(r, 20));
      return json(200, tokens('new', 'r2'));
    }
    return req.headers.get('Authorization') === 'Bearer new'
      ? json(200, {})
      : json(401, { code: 'UNAUTHENTICATED' });
  });

  const results = await Promise.all([authFetch(get('/api/a')), authFetch(get('/api/b')), authFetch(get('/api/c'))]);

  expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
  expect(calls.filter(isRefresh)).toHaveLength(1);
  const refreshBody = await calls.find(isRefresh)!.text();
  expect(JSON.parse(refreshBody)).toEqual({ refreshToken: 'r1' });
  for (const path of ['/api/a', '/api/b', '/api/c']) {
    const forPath = calls.filter((c) => c.url === `${BASE}${path}`);
    expect(forPath.map((c) => c.headers.get('Authorization'))).toEqual(['Bearer old', 'Bearer new']);
  }
  expect(store.current?.refreshToken).toBe('r2');
});

test('late401AfterRefreshUsesStoredTokensWithoutSecondRefresh', async () => {
  // C is sent with the old token together with A and B, but its 401 arrives only after the shared
  // refresh has finished: it must reuse the stored new token, not refresh again (that would reuse r1).
  let releaseC!: () => void;
  const cHeld = new Promise<void>((resolve) => {
    releaseC = resolve;
  });
  const { authFetch, calls, store } = setup(async (req) => {
    if (isRefresh(req)) {
      await new Promise((r) => setTimeout(r, 20));
      return json(200, tokens('new', 'r2'));
    }
    if (req.headers.get('Authorization') === 'Bearer new') return json(200, {});
    if (req.url === `${BASE}/api/c`) await cHeld;
    return json(401, { code: 'UNAUTHENTICATED' });
  });

  const a = authFetch(get('/api/a'));
  const b = authFetch(get('/api/b'));
  const c = authFetch(get('/api/c'));
  const [ra, rb] = await Promise.all([a, b]);
  expect([ra.status, rb.status]).toEqual([200, 200]);
  expect(store.current?.accessToken).toBe('new');

  releaseC();
  const rc = await c;
  expect(rc.status).toBe(200);
  expect(calls.filter(isRefresh)).toHaveLength(1);
  const forC = calls.filter((x) => x.url === `${BASE}/api/c`);
  expect(forC.map((x) => x.headers.get('Authorization'))).toEqual(['Bearer old', 'Bearer new']);
});

test('refreshes before expiry', async () => {
  const { authFetch, calls } = setup(
    (req) => {
      if (isRefresh(req)) return json(200, tokens('new', 'r2'));
      return req.headers.get('Authorization') === 'Bearer new'
        ? json(200, {})
        : json(401, { code: 'UNAUTHENTICATED' });
    },
    tokens('old', 'r1', 10_000),
  );
  const res = await authFetch(get());
  expect(res.status).toBe(200);
  expect(calls.map((c) => c.url)).toEqual([`${BASE}/api/auth/refresh`, `${BASE}/api/me`]);
  expect(calls[1].headers.get('Authorization')).toBe('Bearer new');
});

test('failed refresh clears tokens and signals expiry', async () => {
  const { authFetch, store, onSessionExpired } = setup((req) =>
    isRefresh(req) ? json(401, { code: 'REFRESH_INVALID' }) : json(401, { code: 'UNAUTHENTICATED' }),
  );
  const res = await authFetch(get());
  expect(res.status).toBe(401);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(store.current).toBeNull();
  expect(onSessionExpired).toHaveBeenCalledTimes(1);
});

test('second 401 after refresh is not retried again', async () => {
  const { authFetch, calls } = setup((req) =>
    isRefresh(req) ? json(200, tokens('new', 'r2')) : json(401, { code: 'UNAUTHENTICATED' }),
  );
  const res = await authFetch(get());
  expect(res.status).toBe(401);
  expect(calls.filter((c) => !isRefresh(c))).toHaveLength(2);
  expect(calls.filter(isRefresh)).toHaveLength(1);
});

test('retries CONCURRENT_UPDATE once with same body', async () => {
  let n = 0;
  const { authFetch, calls } = setup(() => (++n === 1 ? json(409, { code: 'CONCURRENT_UPDATE' }) : json(200, {})));
  const req = new Request(`${BASE}/api/stays`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guest: 'Ali' }),
  });
  const res = await authFetch(req);
  expect(res.status).toBe(200);
  expect(calls).toHaveLength(2);
  expect(await calls[0].text()).toBe('{"guest":"Ali"}');
  expect(await calls[1].text()).toBe('{"guest":"Ali"}');
});

test('does not retry other 409 codes', async () => {
  const { authFetch, calls } = setup(() => json(409, { code: 'STAY_CONFLICT' }));
  const res = await authFetch(get());
  expect(res.status).toBe(409);
  expect(calls).toHaveLength(1);
});

test('retries CONCURRENT_UPDATE only once', async () => {
  const { authFetch, calls } = setup(() => json(409, { code: 'CONCURRENT_UPDATE' }));
  const res = await authFetch(get());
  expect(res.status).toBe(409);
  expect(calls).toHaveLength(2);
});

test('networkFailureBecomesNetworkError', async () => {
  const { authFetch } = setup(() => {
    throw new TypeError('Network request failed');
  });
  const client = createClient<paths>({ baseUrl: BASE, fetch: authFetch });
  const failure = (async () => unwrap(await client.GET('/api/me')))();
  await expect(failure).rejects.toBeInstanceOf(ApiError);
  await expect(failure).rejects.toMatchObject({ kind: 'network', code: 'NETWORK' });
});

test('unwrap turns a problem response into an http ApiError', async () => {
  const { authFetch } = setup(() => json(403, { code: 'INSUFFICIENT_ROLE' }));
  const client = createClient<paths>({ baseUrl: BASE, fetch: authFetch });
  const failure = (async () => unwrap(await client.GET('/api/me')))();
  await expect(failure).rejects.toMatchObject({ kind: 'http', status: 403, code: 'INSUFFICIENT_ROLE' });
});
