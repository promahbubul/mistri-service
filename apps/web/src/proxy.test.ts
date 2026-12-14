import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { SESSION_COOKIE } from '@/server/session-cookies';

import { proxy } from './proxy';

/** Where the proxy sends someone, or null when the page may open. */
function redirectOf(path: string, role?: string): string | null {
  const request = new NextRequest(`https://site.test${path}`, {
    headers: role ? { cookie: `${SESSION_COOKIE}=${role}` } : {},
  });
  const location = proxy(request).headers.get('location');
  return location && location.replace('https://site.test', '');
}

describe('proxy', () => {
  it('sends a signed-out visitor to login and remembers the page', () => {
    expect(redirectOf('/checkout')).toBe('/login?next=%2Fcheckout');
    expect(redirectOf('/cart')).toBeNull();
  });

  it('keeps each role in its own area', () => {
    expect(redirectOf('/checkout', 'WORKER')).toBeNull();
    expect(redirectOf('/checkout', 'ADMIN')).toBe('/admin');
  });

  it('sends a signed-in visitor on from login, but never to another site', () => {
    expect(redirectOf('/login', 'CUSTOMER')).toBe('/overview');
    expect(redirectOf('/login?next=%2Fcheckout', 'CUSTOMER')).toBe('/checkout');
    expect(redirectOf('/login?next=%2F%2Fevil.test', 'CUSTOMER')).toBe('/overview');
  });
});
