import { api, setPensionMissingHandler } from './client';
import { ApiError, unwrap } from './errors';

jest.mock('../auth/tokenStore', () => ({
  tokenStore: { load: async () => null, save: async () => {}, clear: async () => {} },
}));

const BASE = 'http://api.test';
const realFetch = global.fetch;

afterEach(() => {
  global.fetch = realFetch;
  jest.useRealTimers();
});

test('timesOutHungRequest', async () => {
  jest.useFakeTimers();
  // Never answers on its own; like real fetch it rejects once the signal aborts.
  global.fetch = jest.fn(
    (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  ) as unknown as typeof fetch;

  const settled = api.GET('/api/me', { baseUrl: BASE }).then(
    () => 'resolved',
    (e: unknown) => e,
  );
  await jest.advanceTimersByTimeAsync(19_999);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(await Promise.race([settled, Promise.resolve('pending')])).toBe('pending');
  await jest.advanceTimersByTimeAsync(1);
  const error = await settled;
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).kind).toBe('network');
});

test('fast request is not affected by the timeout', async () => {
  jest.useFakeTimers();
  global.fetch = jest.fn(
    async () =>
      new Response(JSON.stringify({ id: 'u-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  ) as unknown as typeof fetch;

  const data = unwrap(await api.GET('/api/me', { baseUrl: BASE }));
  expect(data).toEqual({ id: 'u-1' });
  // The timer is cleared once the response arrives, so nothing is left to abort it later.
  expect(jest.getTimerCount()).toBe(0);
});

describe('a 404 inside a pension', () => {
  const answer = (status: number) => {
    global.fetch = jest.fn(
      async () => new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status, headers: { 'Content-Type': 'application/json' } }),
    ) as unknown as typeof fetch;
  };
  const getPension = () => api.GET('/api/pensions/{pid}', { baseUrl: BASE, params: { path: { pid: 'p-1' } } });

  test('asks the session to check the membership', async () => {
    const handler = jest.fn();
    setPensionMissingHandler(handler);
    answer(404);
    await getPension();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('other answers and other paths do not', async () => {
    const handler = jest.fn();
    setPensionMissingHandler(handler);
    answer(403);
    await getPension();
    answer(404);
    await api.GET('/api/me', { baseUrl: BASE });
    expect(handler).not.toHaveBeenCalled();
  });
});
