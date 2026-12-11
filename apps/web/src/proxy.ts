import { NextResponse, type NextRequest } from 'next/server';

import { parseRole, ROLE_HOME, SESSION_COOKIE } from '@/server/session-cookies';

/** Pages and the role allowed on them. `null` = any signed-in user. */
const PROTECTED: { prefix: string; role: 'CUSTOMER' | 'WORKER' | 'ADMIN' | null }[] = [
  { prefix: '/bookings', role: 'CUSTOMER' },
  // Customers apply; a rejected worker applies again (the page checks the rest).
  { prefix: '/become-worker', role: null },
  { prefix: '/dashboard', role: 'WORKER' },
  { prefix: '/my-work', role: 'WORKER' },
  { prefix: '/admin', role: 'ADMIN' },
  { prefix: '/welcome', role: null },
  { prefix: '/change-password', role: null },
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
  if (rule.role && rule.role !== role) {
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Pages only: not the BFF, Next.js assets, or files in public/.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|mockServiceWorker.js).*)'],
};
