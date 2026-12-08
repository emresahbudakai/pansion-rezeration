import { useEffect } from 'react';
import { act, render, waitFor } from '@testing-library/react-native';

import { SessionProvider, useSession } from './SessionProvider';

const mockMe = {
  id: 'u1',
  name: 'Test',
  memberships: [{ pensionId: 'p1', pensionName: 'Pansiyon', role: 'OWNER', notificationsEnabled: true }],
};

jest.mock('@/api/client', () => ({
  setSessionExpiredHandler: jest.fn(),
  api: {
    GET: jest.fn(async (path: string) =>
      path === '/api/me'
        ? { data: mockMe, response: { ok: true } }
        : { data: { minSupportedVersion: '1.0.0' }, response: { ok: true } },
    ),
    POST: jest.fn(async () => ({ response: { ok: true } })),
  },
}));

jest.mock('@/auth/tokenStore', () => ({
  tokenStore: {
    load: jest.fn(async () => ({ accessToken: 'a', refreshToken: 'r', accessExpiresAt: '2999-01-01T00:00:00Z' })),
    save: jest.fn(),
    clear: jest.fn(async () => {}),
  },
}));

jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock'),
);

jest.mock('@/auth/google', () => ({ googleIdToken: jest.fn(), googleSignOut: jest.fn(async () => {}) }));

const mockUnregister = jest.fn(async () => {});
const mockRegister = jest.fn(async () => {});
jest.mock('@/notifications/push', () => ({
  registerPush: () => mockRegister(),
  unregisterPush: () => mockUnregister(),
}));

const mockClearHistory = jest.fn(async () => {});
jest.mock('@/guests/searchHistory', () => ({ clearAllHistory: () => mockClearHistory() }));

const mockSet = jest.fn();
jest.mock('./activePension', () => ({
  activePension: {
    get: jest.fn(async () => null),
    set: (id: string) => mockSet(id),
    clear: jest.fn(async () => {}),
  },
}));

type Session = ReturnType<typeof useSession>;
const latest: { session?: Session } = {};
function Probe() {
  const current = useSession();
  useEffect(() => {
    latest.session = current;
  });
  return null;
}

test('a stored-session start triggers push registration', async () => {
  mockRegister.mockClear();
  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(latest.session?.status).toBe('signedIn'));
  expect(mockRegister).toHaveBeenCalledTimes(1);
});

test('sign-out unregisters the device before logout', async () => {
  const { api } = jest.requireMock('@/api/client');
  const calls: string[] = [];
  mockUnregister.mockImplementation(async () => {
    calls.push('unregister');
  });
  api.POST.mockImplementation(async (path: string) => {
    calls.push(path);
    return { response: { ok: true } };
  });

  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(latest.session?.status).toBe('signedIn'));
  await act(async () => {
    await latest.session!.signOut();
  });
  expect(calls).toEqual(['unregister', '/api/auth/logout']);
});

test('sign-out while the start fetch is still persisting the pension keeps the session signed out', async () => {
  let release: () => void = () => {};
  mockSet.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));

  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(mockSet).toHaveBeenCalledWith('p1'));

  await act(async () => {
    await latest.session!.signOut();
  });
  expect(latest.session?.status).toBe('signedOut');

  await act(async () => {
    release();
  });
  expect(latest.session?.status).toBe('signedOut');
  expect(latest.session?.me).toBeNull();
});

test('sign-out clears the guest search history', async () => {
  mockClearHistory.mockClear();
  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(latest.session?.status).toBe('signedIn'));
  await act(async () => {
    await latest.session!.signOut();
  });
  expect(mockClearHistory).toHaveBeenCalledTimes(1);
});

test('sign-out still ends signed out when clearing the guest history throws', async () => {
  mockClearHistory.mockRejectedValueOnce(new Error('keystore invalidated'));
  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(latest.session?.status).toBe('signedIn'));
  await act(async () => {
    await latest.session!.signOut();
  });
  expect(latest.session?.status).toBe('signedOut');
});

test('a server error at start is kept as the start error, not shown as a network failure', async () => {
  const { api } = jest.requireMock('@/api/client');
  api.GET.mockImplementationOnce(async () => ({
    error: { code: 'INTERNAL_ERROR' },
    response: { ok: false, status: 500 },
  }));
  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(latest.session?.startError).toMatchObject({ kind: 'http', code: 'INTERNAL_ERROR' }));
});
