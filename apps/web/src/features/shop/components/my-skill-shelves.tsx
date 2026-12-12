'use client';

import type { Skill } from '@mistri/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { useMyWorkerProfile } from '@/features/worker-apply/hooks';

import { filtersFromSearch, hasFilters, NO_FILTERS, skillHref } from '../filters';
import { useProductList } from '../hooks';

import { ProductGrid, ProductGridSkeleton } from './product-card';

const PER_SHELF = 4;

/**
 * A worker's shop starts with the products of their own skills (decision 0006 §3), above the full
 * list. Only an extra: while searching, or when something fails, the full list is enough.
 */
export function MySkillShelves() {
  const searching = hasFilters(filtersFromSearch(useSearchParams()));
  const profile = useMyWorkerProfile(!searching);
  if (searching || !profile.data?.skills.length) return null;
  return (
    <div className="flex flex-col gap-6">
      {profile.data.skills.map((skill) => (
        <Shelf key={skill.id} skill={skill} />
      ))}
      <h2 className="text-xl font-semibold">সব পণ্য</h2>
    </div>
  );
}

function Shelf({ skill }: { skill: Skill }) {
  const list = useProductList({ ...NO_FILTERS, skill: skill.id }, PER_SHELF);
  const products = list.data?.pages[0]?.data ?? [];
  if (!list.isPending && products.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">আপনার কাজের জন্য: {skill.nameBn}</h2>
        {list.hasNextPage ? (
          <Button asChild variant="link" className="h-11 px-0">
            <Link href={skillHref(skill.id)}>আরও দেখুন</Link>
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
