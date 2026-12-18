/**
 * Cookie names and rules shared by the BFF (route handler) and proxy.ts (page protection).
 * Keep this file free of Node-only imports: proxy.ts may run in a lighter runtime.
 */
import type { Role } from '@/contracts';

/** Access token, set by the BFF. Only sent to /api/v1, never readable by page JavaScript. */
export const ACCESS_COOKIE = 'mistri_at';
/** Refresh token. The API sets it (path /api/v1/auth); the BFF only passes it through. */
export const REFRESH_COOKIE = 'mistri_rt';
/**
 * The signed-in user's role, so proxy.ts can route pages without calling the API.
 * It only decides which pages to show; the API still checks every request.
 */
export const SESSION_COOKIE = 'mistri_session';

/** Same as the API's refresh token lifetime (30 days). */
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export const ROLES: readonly Role[] = ['CUSTOMER', 'WORKER', 'ADMIN', 'MANAGER'];

export function parseRole(value: string | undefined): Role | null {
  return ROLES.find((role) => role === value) ?? null;
}

/** Where each role lands after login, and its own area of the site. */
export const ROLE_HOME: Record<Role, string> = {
  CUSTOMER: '/overview',
  WORKER: '/dashboard',
  ADMIN: '/admin',
  MANAGER: '/admin',
};
