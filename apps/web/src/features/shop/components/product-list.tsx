'use client';

import { PackageSearch } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';

import { filtersFromSearch, hasFilters, searchFromFilters, type ProductFilters } from '../filters';
import { useProductList } from '../hooks';

import { ProductGrid, ProductGridSkeleton } from './product-card';
import { ProductFiltersBar } from './product-filters';

/** Filters on top (kept in the URL), the matching products below, twelve at a time. */
export function ProductList() {
  const router = useRouter();
  const pathname = usePathname();
  const filters = filtersFromSearch(useSearchParams());
  const skills = useSkills();
  const list = useProductList(filters);
  const products = list.data?.pages.flatMap((page) => page.data) ?? [];

  const update = (change: Partial<ProductFilters>) =>
    router.replace(`${pathname}${searchFromFilters({ ...filters, ...change })}`, { scroll: false });

  return (
    <div className="flex flex-col gap-5">
      <ProductFiltersBar filters={filters} skills={skills.data ?? []} onChange={update} />

      {list.isPending ? (
        <ProductGridSkeleton count={8} />
      ) : list.isError && products.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : products.length > 0 ? (
        <>
          <ProductGrid products={products} />
          {list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : list.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 self-center px-6"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও পণ্য দেখুন'}
            </Button>
          ) : null}
        </>
      ) : hasFilters(filters) ? (
        <EmptyState
          icon={PackageSearch}
          illustration="results"
          title="এই খোঁজে কোনো পণ্য পাওয়া যায়নি"
          description="অন্য নামে খুঁজুন বা অন্য বিভাগ বেছে দেখুন।"
          action={
            <Button variant="action" onClick={() => router.replace(pathname, { scroll: false })}>
              সব ফিল্টার মুছুন
            </Button>
          }
        />
      ) : (
        <EmptyState icon={PackageSearch} illustration="products" title="শপে এখনো কোনো পণ্য নেই" />
      )}
    </div>
  );
}
