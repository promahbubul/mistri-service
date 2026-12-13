'use client';

import Link from 'next/link';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';

import { useSkills } from '../hooks';

import { SkillIcon } from './skill-icon';

/** "কাজের বিভাগ": each skill opens the worker list filtered by it. */
export function SkillGrid() {
  const skills = useSkills();

  if (skills.isPending) {
    return (
      <ul
        aria-busy
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6"
      >
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="h-32 animate-pulse rounded-2xl bg-muted" />
        ))}
      </ul>
    );
  }
  if (skills.isError) {
    return (
      <ErrorState
        message={toApiError(skills.error).message}
        onRetry={() => void skills.refetch()}
      />
    );
  }
  if (skills.data.length === 0) {
    return (
      <div className="rounded-2xl border bg-card">
        <EmptyState
          title="এখনো কোনো বিভাগ যোগ করা হয়নি"
          description="শিগগিরই কাজের বিভাগগুলো এখানে দেখা যাবে।"
        />
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
      {skills.data.map((skill) => (
        <li key={skill.id}>
          <Link
            href={`/workers?skill=${skill.id}`}
            className="group flex h-full flex-col items-center gap-3 rounded-2xl border bg-card p-5 text-center shadow-soft transition-all duration-300 outline-none hover:-translate-y-1 hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground transition-colors group-hover:bg-brand-gradient group-hover:text-white">
              <SkillIcon name={skill.icon} className="size-7" />
            </span>
            <span className="text-sm font-semibold sm:text-base">{skill.nameBn}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
