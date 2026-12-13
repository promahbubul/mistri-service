'use client';

import { useSearchParams } from 'next/navigation';

import { useMyWorkerProfile } from '@/features/worker-apply/hooks';

import { filtersFromSearch, hasFilters } from '../filters';

import { ProductShelf } from './product-shelf';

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
        <ProductShelf
          key={skill.id}
          title={`আপনার কাজের জন্য: ${skill.nameBn}`}
          skillId={skill.id}
        />
      ))}
      <h2 className="text-xl font-semibold">সব পণ্য</h2>
    </div>
  );
}
