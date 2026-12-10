import Constants from 'expo-constants';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { api, setPensionMissingHandler, setSessionExpiredHandler } from '@/api/client';
import { ApiError, unwrap } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import type { components } from '@/api/schema';
import { appleCredential, forgetAppleName } from '@/auth/apple';
import { googleIdToken, googleSignOut } from '@/auth/google';
import { tokenStore, type Tokens } from '@/auth/tokenStore';
import { clearAllHistory, clearHistory } from '@/guests/searchHistory';

import { registerPush, unregisterPush } from '@/notifications/push';

import { activePension } from './activePension';
import type { MembershipView } from './resolveStartRoute';
import { isVersionSupported } from './version';

type MeDto = components['schemas']['MeDto'];

/** An owner's account waiting to be destroyed; nobody is signed in, the id token is kept to undo it. */
export type PendingDeletion = { purgeAfter: string; pensionNames: string[]; provider: 'google' | 'apple'; idToken: string };

type Session = {
  status: 'loading' | 'signedOut' | 'signedIn';
  me: MeDto | null;
  activePensionId: string | null;
  activeMembership: MembershipView | null;
  /** App version vs the server's minimum; 'unknown' when /api/config is unreachable (does not block). */
  versionOk: boolean | 'unknown';
  /** Why startup with a stored session failed (network or server error), null otherwise; `retryStart` tries again. */
  startError: unknown;
  retryStart(): void;
  /** Re-reads /api/config and updates `versionOk`; throws when the server is unreachable. Resolves true when supported. */
  recheckVersion(): Promise<boolean>;
  signInWithGoogle(): Promise<void>;
  signInWithApple(): Promise<void>;
  signInDev(email: string, name?: string): Promise<void>;
  selectPension(id: string): Promise<void>;
  signOut(): Promise<void>;
  refreshMe(): Promise<void>;
  /** The user was removed from the pension they were using; the notice is due until dismissed. */
  accessRemoved: boolean;
  dismissAccessRemoved(): void;
  /** Deletes the account (and the pensions the user owns, which the caller has confirmed), then signs out. */
  deleteAccount(ownedPensionIds: string[]): Promise<void>;
  /** Set when a sign-in found an account held for deletion. */
  pendingDeletion: PendingDeletion | null;
  restoreAccount(): Promise<void>;
  dismissPendingDeletion(): Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

async function fetchVersionStrict(): Promise<boolean | 'unknown'> {
  const current = Constants.expoConfig?.version;
  if (!current) return 'unknown';
  const config = unwrap(await api.GET('/api/config'));
  return isVersionSupported(current, config.minSupportedVersion);
}

async function fetchVersionOk(): Promise<boolean | 'unknown'> {
  try {
    return await fetchVersionStrict();
  } catch {
    return 'unknown';
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Session['status']>('loading');
  const [me, setMe] = useState<MeDto | null>(null);
  const [activePensionId, setActivePensionId] = useState<string | null>(null);
  const [versionOk, setVersionOk] = useState<boolean | 'unknown'>('unknown');
  const [startError, setStartError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [accessRemoved, setAccessRemoved] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);
  const generation = useRef(0);

  // Returns false when the session was signed out meanwhile: the result is dropped.
  // atSignIn: a remembered pension may belong to an earlier account, so losing it is not a removal.
  const fetchMe = useCallback(async (atSignIn = false): Promise<boolean> => {
    const gen = generation.current;
    const dto = unwrap(await api.GET('/api/me'));
    const memberships = dto.memberships;
    const remembered = await activePension.get();
    if (gen !== generation.current) return false;
    let active = memberships.some((m) => m.pensionId === remembered) ? remembered : null;
    const removed = !atSignIn && remembered !== null && !active;
    if (removed) {
      // No other pension is picked: leaving the app screens closes everything that showed the old one.
      await activePension.clear();
      await clearHistory(remembered).catch(() => {}); // guest names: must not stay on the device
    } else if (!active && memberships.length === 1) {
      active = memberships[0].pensionId;
      await activePension.set(active);
    } else if (!active && remembered) {
      await activePension.clear();
    }
    if (gen !== generation.current) return false;
    if (removed) {
      queryClient.clear();
      setAccessRemoved(true);
    }
    setMe(dto);
    setActivePensionId(active);
    return true;
  }, []);

  const loadMe = useCallback(async () => {
    if (await fetchMe()) setStatus('signedIn');
  }, [fetchMe]);

  const markSignedOut = useCallback(() => {
    generation.current++;
    queryClient.clear();
    setMe(null);
    setActivePensionId(null);
    setAccessRemoved(false);
    setStatus('signedOut');
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(markSignedOut);
  }, [markSignedOut]);

  useEffect(() => {
    let checking = false;
    setPensionMissingHandler(() => {
      if (checking) return;
      checking = true;
      // A failed check is dropped: the next 404 asks again.
      fetchMe()
        .catch(() => {})
        .finally(() => {
          checking = false;
        });
    });
  }, [fetchMe]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStartError(null);
      const tokens = await tokenStore.load();
      let failure: unknown = null;
      // Config and /me run in parallel and are applied together, so a too-old version never flashes the app.
      const meResult = tokens
        ? fetchMe().then(
            (applied) => (applied ? ('ok' as const) : ('stale' as const)),
            (e: unknown) => {
              if (e instanceof ApiError && e.kind === 'http' && e.status === 401) return 'expired' as const;
              failure = e;
              return 'failed' as const;
            },
          )
        : Promise.resolve('none' as const);
      const [version, result] = await Promise.all([fetchVersionOk(), meResult]);
      if (cancelled) return;
      setVersionOk(version);
      if (result === 'stale') return;
      if (result === 'ok') {
        setStatus('signedIn');
        void registerPush(); // cold start with a stored session: fire-and-forget
      } else if (result === 'failed') setStartError(failure);
      else setStatus('signedOut');
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt, fetchMe]);

  const recheckVersion = useCallback(async () => {
    const result = await fetchVersionStrict();
    setVersionOk(result);
    return result !== false;
  }, []);

  const completeSignIn = useCallback(
    async (tokens: Tokens) => {
      await tokenStore.save(tokens);
      if (await fetchMe(true)) setStatus('signedIn');
      void registerPush(); // fire-and-forget: never blocks or fails sign-in
    },
    [fetchMe],
  );

  // An account held for deletion is not an error: the sign-in screen then offers to bring it back.
  const signInWith = useCallback(
    async (provider: PendingDeletion['provider'], idToken: string, login: () => Promise<Tokens>) => {
      let tokens: Tokens;
      try {
        tokens = await login();
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== 'ACCOUNT_PENDING_DELETION' || !e.problem?.purgeAfter) throw e;
        setPendingDeletion({ purgeAfter: e.problem.purgeAfter, pensionNames: e.problem.names ?? [], provider, idToken });
        return;
      }
      await completeSignIn(tokens);
    },
    [completeSignIn],
  );

  const signInWithGoogle = useCallback(async () => {
    const idToken = await googleIdToken();
    if (idToken === null) return; // cancelled: not an error
    await signInWith('google', idToken, async () => unwrap(await api.POST('/api/auth/google', { body: { idToken } })));
  }, [signInWith]);

  const signInWithApple = useCallback(async () => {
    const credential = await appleCredential();
    if (credential === null) return; // cancelled: not an error
    await signInWith('apple', credential.idToken, async () => {
      const tokens = unwrap(await api.POST('/api/auth/apple', { body: credential }));
      await forgetAppleName();
      return tokens;
    });
  }, [signInWith]);

  const restoreAccount = useCallback(async () => {
    if (!pendingDeletion) return;
    const { provider, idToken } = pendingDeletion;
    const tokens = unwrap(await api.POST(`/api/auth/${provider}/restore`, { body: { idToken } }));
    await completeSignIn(tokens);
    setPendingDeletion(null);
  }, [pendingDeletion, completeSignIn]);

  const dismissPendingDeletion = useCallback(async () => {
    setPendingDeletion(null);
    await googleSignOut(); // so the next sign-in asks which Google account
  }, []);

  const signInDev = useCallback(
    async (email: string, name?: string) => {
      // The require must sit inside the __DEV__ branch so release bundles drop devLogin.
      if (__DEV__) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { devLogin } = require('@/auth/devLogin') as typeof import('@/auth/devLogin');
        await completeSignIn(await devLogin(email, name));
        return;
      }
      throw new Error('dev login is not available');
    },
    [completeSignIn],
  );

  const selectPension = useCallback(async (id: string) => {
    await activePension.set(id);
    setActivePensionId(id);
  }, []);

  const signOut = useCallback(async () => {
    // The device registration goes first: logout invalidates the access token the unregister call needs.
    await unregisterPush();
    try {
      await api.POST('/api/auth/logout');
    } catch {
      // Offline or already expired: sign out locally anyway.
    }
    await tokenStore.clear();
    await activePension.clear();
    try {
      await clearAllHistory(); // guest names are personal data: nothing stays on the device
    } catch {
      // A failing keystore must not leave the UI signed in with the tokens already gone.
    }
    markSignedOut();
    await googleSignOut();
  }, [markSignedOut]);

  const deleteAccount = useCallback(
    async (ownedPensionIds: string[]) => {
      unwrap(await api.POST('/api/me/deletion', { body: { ownedPensionIds } }));
      await signOut();
    },
    [signOut],
  );

  const value = useMemo<Session>(() => {
    const activeMembership = me?.memberships.find((m) => m.pensionId === activePensionId) ?? null;
    return {
      status,
      me,
      activePensionId,
      activeMembership,
      versionOk,
      startError,
      retryStart: () => setAttempt((n) => n + 1),
      recheckVersion,
      signInWithGoogle,
      signInWithApple,
      signInDev,
      selectPension,
      signOut,
      refreshMe: loadMe,
      accessRemoved,
      dismissAccessRemoved: () => setAccessRemoved(false),
      deleteAccount,
      pendingDeletion,
      restoreAccount,
      dismissPendingDeletion,
    };
  }, [status, me, activePensionId, accessRemoved, deleteAccount, pendingDeletion, restoreAccount, dismissPendingDeletion, versionOk, startError, recheckVersion, signInWithGoogle, signInWithApple, signInDev, selectPension, signOut, loadMe]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

export function useCan(): { edit: boolean; manage: boolean } {
  const role = useSession().activeMembership?.role;
  return { edit: role === 'OWNER' || role === 'EDITOR', manage: role === 'OWNER' };
}
