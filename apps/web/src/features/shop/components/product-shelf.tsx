'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';

import { NO_FILTERS, skillHref } from '../filters';
import { useProductList } from '../hooks';

import { ProductGrid, ProductGridSkeleton } from './product-card';

const PER_SHELF = 4;

/** A few products of one work category. Only an extra: nothing at all when there are none. */
export function ProductShelf({
  title,
  skillId,
  inStockOnly = false,
}: {
  title: string;
  skillId: number;
  inStockOnly?: boolean;
}) {
  const list = useProductList({ ...NO_FILTERS, skill: skillId, inStockOnly }, PER_SHELF);
  const products = list.data?.pages[0]?.data ?? [];
  if (!list.isPending && products.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{title}</h2>
        {list.hasNextPage ? (
          <Button asChild variant="link" className="h-11 px-0">
            <Link href={skillHref(skillId)}>আরও দেখুন</Link>
          </Button>
        ) : null}
      </div>
      {list.isPending ? (
        <ProductGridSkeleton count={PER_SHELF} />
      ) : (
        <ProductGrid products={products} />
      )}
    </section>
  );
}
