'use client';

import { ChevronRight } from 'lucide-react';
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
      <ul aria-busy className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="h-[4.5rem] animate-pulse rounded-lg bg-muted" />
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
      <div className="rounded-lg border bg-card">
        <EmptyState
          title="এখনো কোনো বিভাগ যোগ করা হয়নি"
          description="শিগগিরই কাজের বিভাগগুলো এখানে দেখা যাবে।"
        />
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {skills.data.map((skill) => (
        <li key={skill.id}>
          <Link
            href={`/workers?skill=${skill.id}`}
            className="group flex h-full items-center gap-3 rounded-lg border bg-card p-3 transition-colors outline-none hover:border-primary hover:bg-secondary/40 focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-4"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
              <SkillIcon name={skill.icon} className="size-6" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold sm:text-base">
              {skill.nameBn}
            </span>
            <ChevronRight
              className="hidden size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:block"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
