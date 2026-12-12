import type { AuthUser } from '@mistri/shared';

import { ROLE_HOME } from '@/server/session-cookies';

/**
 * Only follow `?next=` to a page on this site: "/bookings" yes, "//evil.com" or
 * "https://evil.com" no (open redirect).
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return null;
  }
  return next;
}

/** Where to go after signing in: the new-password page first if the admin reset it. */
export function pathAfterSignIn(user: AuthUser, next?: string | null): string {
  if (user.mustChangePassword) return '/change-password';
  const target = safeNextPath(next);
  return target ?? ROLE_HOME[user.role];
}
