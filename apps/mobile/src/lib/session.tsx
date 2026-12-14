import type { AuthTokensResponse, AuthUser, Role } from '@/contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { authApi } from '@/features/auth/api';
import { unregisterPush } from '@/features/notifications/push';

import { onSessionExpired } from './api-client';
import { ApiError, toApiError, UNKNOWN_ERROR_MESSAGE } from './api-error';
import { tokenStore } from './token-store';

/** Roles that use the mobile app. Admins work on the web app. */
export type MobileRole = Extract<Role, 'CUSTOMER' | 'WORKER'>;

/**
 * - loading: reading saved tokens and asking GET /me (splash screen stays up)
 * - offline: tokens are saved but /me could not be reached; the user can retry
 */
export type SessionStatus = 'loading' | 'signedOut' | 'signedIn' | 'offline';

interface Session {
  status: SessionStatus;
  user: AuthUser | null;
  /** The signed-in user's role, null when signed out. */
  role: MobileRole | null;
  /** Store the tokens from login / register / a password change and sign in. */
  startSession: (response: AuthTokensResponse) => Promise<void>;
  signOut: () => Promise<void>;
  /** Try GET /me again after `offline`. */
  retry: () => void;
  /** Read the user again (GET /me), e.g. after applying as a worker changed the role. */
  refresh: () => Promise<void>;
  /** Show the user as the api just returned it (PATCH /me). */
  updateUser: (user: AuthUser) => void;
}

const SessionContext = createContext<Session | null>(null);

export const ADMIN_ON_WEB_MESSAGE = 'অ্যাডমিন প্যানেল মোবাইল অ্যাপে নেই। ওয়েবসাইটে লগইন করুন।';

const isMobileRole = (role: Role): role is MobileRole => role === 'CUSTOMER' || role === 'WORKER';

/** Best effort: the tokens are forgotten on the phone even if the server cannot be told. */
async function revoke(refreshToken: string | undefined) {
  if (!refreshToken) return;
  try {
    await authApi.logout(refreshToken);
  } catch {
    // Offline or already expired: nothing more to do.
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [attempt, setAttempt] = useState(0);

  const endSession = useCallback(() => {
    tokenStore.clear();
    queryClient.clear();
    setUser(null);
    setStatus('signedOut');
  }, [queryClient]);

  // The API client calls this when even the refresh token is refused.
  useEffect(() => {
    onSessionExpired(endSession);
    return () => onSessionExpired(null);
  }, [endSession]);

  // App start (and retry): saved tokens → GET /me.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tokens = await tokenStore.load();
      if (!tokens) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      try {
        const me = await authApi.me();
        if (cancelled) return;
        if (!isMobileRole(me.role)) {
          await revoke(tokenStore.get()?.refreshToken);
          endSession();
          return;
        }
        setUser(me);
        setStatus('signedIn');
      } catch (error) {
        if (cancelled) return;
        // 401 → the client already ended the session. Anything else: keep the tokens, offer retry.
        if (toApiError(error).status === 401) endSession();
        else setStatus('offline');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt, endSession]);

  const startSession = useCallback(async (response: AuthTokensResponse) => {
    const { accessToken, refreshToken, user: signedIn } = response;
    if (!refreshToken) {
      // The API sends it only with `x-client: mobile`; without it the session could not last.
      throw new ApiError({ status: 200, code: 'INVALID_RESPONSE', message: UNKNOWN_ERROR_MESSAGE });
    }
    if (!isMobileRole(signedIn.role)) {
      await revoke(refreshToken);
      throw new ApiError({ status: 403, code: 'FORBIDDEN', message: ADMIN_ON_WEB_MESSAGE });
    }
    tokenStore.set({ accessToken, refreshToken });
    setUser(signedIn);
    setStatus('signedIn');
  }, []);

  const signOut = useCallback(async () => {
    const tokens = tokenStore.get();
    endSession();
    await unregisterPush(tokens?.accessToken);
    await revoke(tokens?.refreshToken);
  }, [endSession]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  const refresh = useCallback(async () => {
    const me = await authApi.me();
    if (isMobileRole(me.role)) setUser(me);
  }, []);

  const value = useMemo<Session>(
    () => ({
      status,
      user,
      role: status === 'signedIn' && user && isMobileRole(user.role) ? user.role : null,
      startSession,
      signOut,
      retry,
      refresh,
      updateUser: setUser,
    }),
    [status, user, startSession, signOut, retry, refresh],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}
