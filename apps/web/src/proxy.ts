import { NextResponse, type NextRequest } from 'next/server';

import type { Role } from '@mistri/shared';

import { parseRole, ROLE_HOME, SESSION_COOKIE } from '@/server/session-cookies';

/** Pages and the roles allowed on them. `null` = any signed-in user. */
const PROTECTED: { prefix: string; roles: Role[] | null }[] = [
  { prefix: '/bookings', roles: ['CUSTOMER'] },
  { prefix: '/book', roles: ['CUSTOMER'] },
  // One booking: the customer's own, or a job given to the worker (the api checks which).
  { prefix: '/booking', roles: ['CUSTOMER', 'WORKER'] },
  // Customers apply; a rejected worker applies again (the page checks the rest).
  { prefix: '/become-worker', roles: null },
  { prefix: '/dashboard', roles: ['WORKER'] },
  { prefix: '/my-work', roles: ['WORKER'] },
  { prefix: '/jobs', roles: ['WORKER'] },
  { prefix: '/commissions', roles: ['WORKER'] },
  { prefix: '/earnings', roles: ['WORKER'] },
  { prefix: '/admin', roles: ['ADMIN'] },
  { prefix: '/welcome', roles: null },
  { prefix: '/change-password', roles: null },
];

/** Pages for signed-out users only. */
const GUEST_ONLY = ['/login', '/register'];

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Sends signed-out users to /login and keeps each role in its own area. This only decides which
 * page to show; the API still checks the token and role on every request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const role = parseRole(request.cookies.get(SESSION_COOKIE)?.value);

  if (role && GUEST_ONLY.some((prefix) => matches(pathname, prefix))) {
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }

  const rule = PROTECTED.find(({ prefix }) => matches(pathname, prefix));
  if (!rule) return NextResponse.next();

  if (!role) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  if (rule.roles && !rule.roles.includes(role)) {
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Pages only: not the BFF, Next.js assets, or files in public/.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|mockServiceWorker.js).*)'],
};
