import type { Product } from '@mistri/shared';
import Link from 'next/link';

import { priceText, stockLevel } from '../format';

import { ProductImage } from './product-image';
import { StockBadge } from './stock-badge';

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4';

/** Product cards: two in a row on a phone, up to four on a wide screen. */
export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <ul className={GRID}>
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count }: { count: number }) {
  return (
    <ul aria-busy className={GRID}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="h-64 animate-pulse rounded-xl bg-muted" />
      ))}
      <li className="sr-only">পণ্য আনা হচ্ছে…</li>
    </ul>
  );
}

/** One product in a list. Stock is only mentioned when it is low or gone. */
function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/shop/${product.id}`}
      className="flex h-full flex-col overflow-hidden rounded-xl border bg-card outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {/* The name is right below, so the picture adds nothing for a screen reader. */}
      <ProductImage src={product.images[0]?.url} alt="" />
      <span className="flex flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 font-medium">{product.nameBn}</span>
        <span className="mt-auto font-semibold text-primary">{priceText(product)}</span>
        {stockLevel(product.stock) === 'IN' ? null : <StockBadge product={product} />}
      </span>
    </Link>
  );
}
