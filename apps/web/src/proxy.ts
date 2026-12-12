import { NextResponse, type NextRequest } from 'next/server';

import { safeNextPath } from '@/features/auth/navigation';
import { GUEST_ONLY, PROTECTED } from '@/server/page-access';
import { parseRole, ROLE_HOME, SESSION_COOKIE } from '@/server/session-cookies';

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
    const next = safeNextPath(request.nextUrl.searchParams.get('next'));
    return NextResponse.redirect(new URL(next ?? ROLE_HOME[role], request.url));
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
