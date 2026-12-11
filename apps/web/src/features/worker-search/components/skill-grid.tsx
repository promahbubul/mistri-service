'use client';

import Link from 'next/link';

import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';

import { useSkills } from '../hooks';

import { SkillIcon } from './skill-icon';

/** "কাজের বিভাগ": each skill opens the worker list filtered by it. */
export function SkillGrid() {
  const skills = useSkills();

  if (skills.isPending) {
    return (
      <ul aria-busy className="grid grid-cols-4 gap-3 sm:grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="aspect-square animate-pulse rounded-xl bg-muted" />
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
  return (
    <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8">
      {skills.data.map((skill) => (
        <li key={skill.id}>
          <Link
            href={`/workers?skill=${skill.id}`}
            className="flex flex-col items-center gap-1.5 rounded-xl p-1 text-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <SkillIcon name={skill.icon} className="size-6" />
            </span>
            <span className="text-xs font-medium">{skill.nameBn}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
