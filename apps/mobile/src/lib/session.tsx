import type { Role } from '@mistri/shared';
import { createContext, use, useMemo, useState, type ReactNode } from 'react';

/** Roles that use the mobile app. Admins work on the web app. */
export type MobileRole = Extract<Role, 'CUSTOMER' | 'WORKER'>;

interface Session {
  role: MobileRole | null;
  signInAs: (role: MobileRole) => void;
  signOut: () => void;
}

const SessionContext = createContext<Session | null>(null);

/**
 * STUB until K3: keeps the role in memory only (lost on reload) and never calls the API.
 * K3 replaces it with the real login, tokens in expo-secure-store and the user from GET /me,
 * keeping the same `useSession()` shape so the route guards do not change.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<MobileRole | null>(null);
  const value = useMemo<Session>(
    () => ({ role, signInAs: setRole, signOut: () => setRole(null) }),
    [role],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}
