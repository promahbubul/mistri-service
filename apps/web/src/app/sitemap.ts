import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';

import { APPROVED_ON } from '@/features/legal/approval';
import { listWorkerIds } from '@/server/public-api';
import { SITE_URL } from '@/server/site-url';

/** Public pages. The legal pages join once their text is approved (until then: noindex). */
const PAGES = ['/', '/workers', '/contact', ...(APPROVED_ON ? ['/privacy', '/terms'] : [])];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  const { ids, complete } = await listWorkerIds();
  // Built without the API: list the fixed pages now and try again a minute later.
  if (complete) cacheLife('hours');
  else cacheLife('minutes');
  return [...PAGES, ...ids.map((id) => `/workers/${id}`)].map((path) => ({
    url: `${SITE_URL}${path}`,
  }));
}
