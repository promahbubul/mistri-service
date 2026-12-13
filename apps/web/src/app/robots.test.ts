import { afterEach, describe, expect, it, vi } from 'vitest';

import robots from './robots';

afterEach(() => vi.unstubAllEnvs());

describe('robots', () => {
  it('closes the pages that need a login, but not the API the public pages read', () => {
    vi.stubEnv('NEXT_PUBLIC_API_MOCKING', '');
    const { rules, sitemap } = robots();
    expect(rules).toMatchObject({ disallow: expect.arrayContaining(['/admin', '/bookings']) });
    expect(rules).not.toMatchObject({ disallow: expect.arrayContaining(['/api/']) });
    expect(sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it('closes everything on a copy that runs on the fake API', () => {
    vi.stubEnv('NEXT_PUBLIC_API_MOCKING', 'enabled');
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });
});
