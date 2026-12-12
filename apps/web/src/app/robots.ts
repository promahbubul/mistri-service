import type { MetadataRoute } from 'next';

import { PROTECTED } from '@/server/page-access';
import { SITE_URL } from '@/server/site-url';

/** Search engines get the public pages only, and nothing from a copy that runs on the fake API. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.NEXT_PUBLIC_API_MOCKING === 'enabled') {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    // /api stays open: Google runs our pages, and those load their data from /api/v1.
    rules: { userAgent: '*', disallow: PROTECTED.map(({ prefix }) => prefix) },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
