import type { MetadataRoute } from 'next';

import { PROTECTED } from '@/server/page-access';
import { SITE_URL } from '@/server/site';

/** Drops a prefix another one already covers (/admin/sms under /admin): a shorter, quieter list. */
function topPrefixes(prefixes: string[]): string[] {
  const covered = (prefix: string) =>
    prefixes.some((other) => other !== prefix && prefix.startsWith(`${other}/`));
  return [...new Set(prefixes.filter((prefix) => !covered(prefix)))];
}

/** Search engines get the public pages only, and nothing from a copy that runs on the fake API. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.NEXT_PUBLIC_API_MOCKING === 'enabled') {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    // /api stays open: Google runs our pages, and those load their data from /api/v1.
    rules: { userAgent: '*', disallow: topPrefixes(PROTECTED.map(({ prefix }) => prefix)) },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
