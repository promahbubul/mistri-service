import type { Product } from '@mistri/shared';
import type { Metadata } from 'next';

import type { Lookup } from '@/server/public-api';
import { SITE_OPEN_GRAPH } from '@/server/site';

import { priceText, stockText } from './format';

const ABOUT_LENGTH = 120;

/** Title, text and picture of a product page, general ones when the API did not answer. */
export function productMetadata(lookup: Lookup<Product>): Metadata {
  if (lookup.status !== 'found') {
    return {
      title: 'শপের পণ্য',
      ...(lookup.status === 'missing' && { robots: { index: false } }),
    };
  }
  const product = lookup.item;
  const about = product.description?.replace(/\s+/g, ' ').trim() ?? '';
  const image = product.images[0]?.url;
  return {
    title: product.nameBn,
    description: [
      `${product.nameBn}, দাম ${priceText(product)}, ${stockText(product)}।`,
      about.length > ABOUT_LENGTH ? `${about.slice(0, ABOUT_LENGTH).trimEnd()}…` : about,
    ]
      .filter(Boolean)
      .join(' '),
    // A page's openGraph replaces the site's as a whole, so start from it.
    ...(image && {
      openGraph: { ...SITE_OPEN_GRAPH, images: [image] },
      twitter: { card: 'summary_large_image', images: [image] },
    }),
  };
}
