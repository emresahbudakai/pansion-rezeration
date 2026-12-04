import type { Tokens } from '../auth/tokenStore';
import { networkError } from './errors';

export type TokenStoreLike = {
  load(): Promise<Tokens | null>;
  save(t: Tokens): Promise<void>;
  clear(): Promise<void>;
};

type Deps = {
  baseFetch: typeof fetch;
  store: TokenStoreLike;
  baseUrl: string;
  onSessionExpired: () => void;
  now?: () => number;
};

/** Refresh this long before the access token expires. */
const EARLY_REFRESH_MS = 30_000;

/** ok: new tokens; expired: the server rejected the refresh token; failed: transient (5xx, bad body). */
type RefreshResult = { status: 'ok'; tokens: Tokens } | { status: 'expired' } | { status: 'failed' };

async function problemCode(res: Response): Promise<string | undefined> {
  try {
    const body: unknown = await res.clone().json();
    const code = (body as { code?: unknown } | null)?.code;
    return typeof code === 'string' ? code : undefined;
  } catch {
    return undefined;
  }
}

export function createAuthFetch(deps: Deps): (req: Request) => Promise<Response> {
  const { baseFetch, store, baseUrl, onSessionExpired } = deps;
  const now = deps.now ?? Date.now;

  // Refresh tokens rotate and reuse revokes every session: at most one refresh request in flight.
  let inflight: Promise<RefreshResult> | null = null;

  async function doRefresh(): Promise<RefreshResult> {
    const current = await store.load();
    if (!current) return { status: 'expired' };
    const res = await baseFetch(
      new Request(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      }),
    );
    if (res.status === 400 || res.status === 401) {
      await store.clear();
      onSessionExpired();
      return { status: 'expired' };
    }
    if (!res.ok) return { status: 'failed' };
    const tokens = (await res.json()) as Tokens;
    await store.save({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: tokens.accessExpiresAt,
    });
    return { status: 'ok', tokens };
  }

  function refresh(): Promise<RefreshResult> {
    if (!inflight) {
      inflight = doRefresh().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  }

  function expiresSoon(t: Tokens): boolean {
    return Date.parse(t.accessExpiresAt) - now() < EARLY_REFRESH_MS;
  }

  return async function authFetch(req: Request): Promise<Response> {
    // The body can be read only once: keep a pristine copy and send clones of it.
    const pristine = req.clone();

    async function send(tokens: Tokens | null): Promise<Response> {
      const attempt = pristine.clone();
      if (tokens) attempt.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
      try {
        return await baseFetch(attempt);
      } catch {
        throw networkError();
      }
    }

    async function sendWithRefresh(): Promise<Response> {
      let tokens = await store.load();
      if (tokens && expiresSoon(tokens)) {
        try {
          const result = await refresh();
          if (result.status === 'ok') tokens = result.tokens;
          else if (result.status === 'expired') tokens = null;
        } catch {
          // Transient failure: try the request with the current token, a 401 is handled below.
        }
      }

      const res = await send(tokens);
      if (res.status !== 401 || !tokens) return res;

      // Another request may have refreshed already: use its tokens instead of refreshing again.
      const stored = await store.load();
      let next: Tokens | null = null;
      if (stored && stored.accessToken !== tokens.accessToken) {
        next = stored;
      } else {
        let result: RefreshResult;
        try {
          result = await refresh();
        } catch {
          throw networkError();
        }
        if (result.status === 'ok') next = result.tokens;
      }
      return next ? send(next) : res;
    }

    const res = await sendWithRefresh();
    if (res.status === 409 && (await problemCode(res)) === 'CONCURRENT_UPDATE') {
      return sendWithRefresh();
    }
    return res;
  };
}
