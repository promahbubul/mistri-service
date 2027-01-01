import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';

import { APPROVED_ON } from '@/features/legal/approval';
import { listProductIds, listWorkerIds } from '@/server/public-api';
import { SITE_URL } from '@/server/site';

/** Public pages. The legal pages join once their text is approved (until then: noindex). */
const PAGES = [
  '/',
  '/workers',
  '/shop',
  '/contact',
  ...(APPROVED_ON ? ['/privacy', '/terms', '/policies'] : []),
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  const [workers, products] = await Promise.all([listWorkerIds(), listProductIds()]);
  // Built without the API: list the fixed pages now and try again a minute later.
  if (workers.complete && products.complete) cacheLife('hours');
  else cacheLife('minutes');
  return [
    ...PAGES,
    ...workers.ids.map((id) => `/workers/${id}`),
    ...products.ids.map((id) => `/shop/${id}`),
  ].map((path) => ({
    url: `${SITE_URL}${path}`,
  }));
}
