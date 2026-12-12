import type { Metadata } from 'next';
import { cacheLife } from 'next/cache';
import { Suspense } from 'react';

import { TitleAtRequestTime } from '@/components/layout/title-at-request-time';
import { ProductDetail } from '@/features/shop/components/product-detail';
import { productMetadata } from '@/features/shop/seo';
import { lookUpProduct } from '@/server/public-api';

async function cachedProduct(id: string) {
  'use cache';
  // Minutes, not hours: the description gives the price and the stock.
  cacheLife('minutes');
  return lookUpProduct(id);
}

export async function generateMetadata({ params }: PageProps<'/shop/[id]'>): Promise<Metadata> {
  return productMetadata(await cachedProduct((await params).id));
}

/** The server only names the page, for search engines and shared links; the browser loads the rest. */
export default function ProductPage() {
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6">
      <ProductDetail />
      <Suspense fallback={null}>
        <TitleAtRequestTime />
      </Suspense>
    </section>
  );
}
