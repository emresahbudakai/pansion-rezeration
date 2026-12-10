import { useEffect } from 'react';
import { act, render, waitFor } from '@testing-library/react-native';

import { queryClient } from '@/api/queryClient';

import { SessionProvider, useSession } from './SessionProvider';

const mockMe = {
  id: 'u1',
  name: 'Test',
  memberships: [{ pensionId: 'p1', pensionName: 'Pansiyon', role: 'OWNER', notificationsEnabled: true }],
};

let mockPensionMissing: () => void = () => {};
jest.mock('@/api/client', () => ({
  setSessionExpiredHandler: jest.fn(),
  setPensionMissingHandler: (handler: () => void) => {
    mockPensionMissing = handler;
  },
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

jest.mock('@/auth/apple', () => ({ appleCredential: jest.fn(), forgetAppleName: jest.fn(async () => {}) }));
jest.mock('@/auth/google', () => ({ googleIdToken: jest.fn(), googleSignOut: jest.fn(async () => {}) }));

const mockUnregister = jest.fn(async () => {});
const mockRegister = jest.fn(async () => {});
jest.mock('@/notifications/push', () => ({
  registerPush: () => mockRegister(),
  unregisterPush: () => mockUnregister(),
}));

const mockClearHistory = jest.fn(async () => {});
const mockClearOne = jest.fn(async (_id: string) => {});
jest.mock('@/guests/searchHistory', () => ({
  clearAllHistory: () => mockClearHistory(),
  clearHistory: (id: string) => mockClearOne(id),
}));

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

describe('removed from the team', () => {
  const { api } = jest.requireMock('@/api/client');
  const { activePension } = jest.requireMock('./activePension');
  const original = api.GET.getMockImplementation();
  const other = { pensionId: 'p2', pensionName: 'Diğer', role: 'EDITOR', notificationsEnabled: true };
  const serveMe = (memberships: unknown[]) =>
    api.GET.mockImplementation(async (path: string) =>
      path === '/api/me'
        ? { data: { ...mockMe, memberships }, response: { ok: true } }
        : { data: { minSupportedVersion: '1.0.0' }, response: { ok: true } },
    );

  beforeEach(() => {
    mockSet.mockReset();
    mockClearOne.mockClear();
    activePension.clear.mockClear();
    activePension.get.mockResolvedValue('p1');
    serveMe(mockMe.memberships);
    queryClient.clear();
  });
  afterEach(() => {
    api.GET.mockImplementation(original);
    activePension.get.mockResolvedValue(null);
  });

  const start = async () => {
    await render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(latest.session?.status).toBe('signedIn'));
  };

  test('while the app is open: the data goes, no pension stays active and the notice is due', async () => {
    await start();
    queryClient.setQueryData(['guests', 'p1'], ['Ali']);
    serveMe([other]);
    await act(async () => mockPensionMissing());

    expect(latest.session).toMatchObject({ status: 'signedIn', activePensionId: null, accessRemoved: true });
    expect(latest.session?.me?.memberships).toEqual([other]);
    expect(queryClient.getQueryData(['guests', 'p1'])).toBeUndefined();
    expect(mockClearOne).toHaveBeenCalledWith('p1');
    expect(activePension.clear).toHaveBeenCalled();

    await act(async () => latest.session!.dismissAccessRemoved());
    expect(latest.session?.accessRemoved).toBe(false);
  });

  test('a 404 for a single missing record changes nothing', async () => {
    await start();
    queryClient.setQueryData(['guests', 'p1'], ['Ali']);
    await act(async () => mockPensionMissing());
    expect(latest.session).toMatchObject({ activePensionId: 'p1', accessRemoved: false });
    expect(queryClient.getQueryData(['guests', 'p1'])).toEqual(['Ali']);
  });

  test('several 404s at once ask the server once', async () => {
    await start();
    api.GET.mockClear();
    await act(async () => {
      mockPensionMissing();
      mockPensionMissing();
    });
    expect(api.GET).toHaveBeenCalledTimes(1);
  });

  test('a failed check keeps the session as it is', async () => {
    await start();
    api.GET.mockRejectedValue(new Error('offline'));
    await act(async () => mockPensionMissing());
    expect(latest.session).toMatchObject({ status: 'signedIn', activePensionId: 'p1', accessRemoved: false });
  });

  test('removed while the app was closed: the notice is due at the next start', async () => {
    serveMe([]);
    await start();
    expect(latest.session).toMatchObject({ activePensionId: null, accessRemoved: true });
  });

  test('leaving on your own gives no notice', async () => {
    await start();
    activePension.get.mockResolvedValue(null); // personal settings clears it before refreshMe
    serveMe([]);
    await act(async () => latest.session!.refreshMe());
    expect(latest.session).toMatchObject({ activePensionId: null, accessRemoved: false });
  });

  test("signing in does not announce a pension an earlier account left behind", async () => {
    const { tokenStore } = jest.requireMock('@/auth/tokenStore');
    tokenStore.load.mockResolvedValueOnce(null);
    const { googleIdToken } = jest.requireMock('@/auth/google');
    googleIdToken.mockResolvedValueOnce('id-token');
    api.POST.mockResolvedValueOnce({ data: {}, response: { ok: true } });
    serveMe([other]);
    await render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(latest.session?.status).toBe('signedOut'));
    await act(async () => latest.session!.signInWithGoogle());
    expect(latest.session).toMatchObject({ status: 'signedIn', activePensionId: 'p2', accessRemoved: false });
  });
});

describe('account deletion', () => {
  const { api } = jest.requireMock('@/api/client');
  const { tokenStore } = jest.requireMock('@/auth/tokenStore');
  const { googleIdToken } = jest.requireMock('@/auth/google');
  const start = async (status: string) => {
    await render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(latest.session?.status).toBe(status));
  };
  beforeEach(() => {
    api.POST.mockReset().mockResolvedValue({ data: {}, response: { ok: true } });
  });

  test('deletes on the server, then signs out', async () => {
    await start('signedIn');
    await act(async () => latest.session!.deleteAccount(['p1']));
    expect(api.POST.mock.calls[0]).toEqual(['/api/me/deletion', { body: { ownedPensionIds: ['p1'] } }]);
    expect(latest.session?.status).toBe('signedOut');
  });

  test('when the server refuses, the session stays', async () => {
    await start('signedIn');
    api.POST.mockResolvedValue({ error: { code: 'OWNED_PENSIONS_CHANGED' }, response: { ok: false, status: 409 } });
    await act(async () => {
      await expect(latest.session!.deleteAccount([])).rejects.toMatchObject({ code: 'OWNED_PENSIONS_CHANGED' });
    });
    expect(latest.session?.status).toBe('signedIn');
  });

  test('signing in to a held account offers it back; restoring signs in', async () => {
    tokenStore.load.mockResolvedValueOnce(null);
    await start('signedOut');
    googleIdToken.mockResolvedValueOnce('id-token');
    api.POST.mockResolvedValueOnce({
      error: { code: 'ACCOUNT_PENDING_DELETION', purgeAfter: '2027-01-09T12:00:00Z', names: ['Köy'] },
      response: { ok: false, status: 409 },
    });
    await act(async () => latest.session!.signInWithGoogle());
    expect(latest.session).toMatchObject({
      status: 'signedOut',
      pendingDeletion: { purgeAfter: '2027-01-09T12:00:00Z', pensionNames: ['Köy'], provider: 'google', idToken: 'id-token' },
    });

    await act(async () => latest.session!.restoreAccount());
    expect(api.POST).toHaveBeenLastCalledWith('/api/auth/google/restore', { body: { idToken: 'id-token' } });
    expect(latest.session).toMatchObject({ status: 'signedIn', pendingDeletion: null });
  });
});

describe('Apple ile giriş', () => {
  const { api } = jest.requireMock('@/api/client');
  const { tokenStore } = jest.requireMock('@/auth/tokenStore');
  const { appleCredential, forgetAppleName } = jest.requireMock('@/auth/apple');
  beforeEach(async () => {
    api.POST.mockReset().mockResolvedValue({ data: {}, response: { ok: true } });
    forgetAppleName.mockClear();
    tokenStore.load.mockResolvedValueOnce(null);
    await render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(latest.session?.status).toBe('signedOut'));
  });

  test('sends the token and the name, then forgets the kept name', async () => {
    appleCredential.mockResolvedValueOnce({ idToken: 'a-token', name: 'Ayşe Kaya' });
    await act(async () => latest.session!.signInWithApple());
    expect(api.POST.mock.calls[0]).toEqual(['/api/auth/apple', { body: { idToken: 'a-token', name: 'Ayşe Kaya' } }]);
    expect(forgetAppleName).toHaveBeenCalledTimes(1);
    expect(latest.session?.status).toBe('signedIn');
  });

  test('when the server cannot be reached, the name is kept for the next try', async () => {
    appleCredential.mockResolvedValueOnce({ idToken: 'a-token', name: 'Ayşe Kaya' });
    api.POST.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await expect(latest.session!.signInWithApple()).rejects.toThrow('offline');
    });
    expect(forgetAppleName).not.toHaveBeenCalled();
    expect(latest.session?.status).toBe('signedOut');
  });

  test('cancelling changes nothing', async () => {
    appleCredential.mockResolvedValueOnce(null);
    await act(async () => latest.session!.signInWithApple());
    expect(api.POST).not.toHaveBeenCalled();
  });

  test('a held account is restored through Apple, not Google', async () => {
    appleCredential.mockResolvedValueOnce({ idToken: 'a-token', name: null });
    api.POST.mockResolvedValueOnce({
      error: { code: 'ACCOUNT_PENDING_DELETION', purgeAfter: '2027-01-09T12:00:00Z', names: ['Köy'] },
      response: { ok: false, status: 409 },
    });
    await act(async () => latest.session!.signInWithApple());
    await act(async () => latest.session!.restoreAccount());
    expect(api.POST).toHaveBeenLastCalledWith('/api/auth/apple/restore', { body: { idToken: 'a-token' } });
    expect(latest.session).toMatchObject({ status: 'signedIn', pendingDeletion: null });
  });
});
