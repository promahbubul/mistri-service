'use client';

import type { SkillGroup } from '@/contracts';
import { ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';

import { useSkills } from '../hooks';
import { skillPhoto } from '../skill-photos';

import { SkillIcon } from './skill-icon';

/** "কাজের বিভাগ" of one section: each skill opens the worker list filtered by it. */
export function SkillGrid({ group = 'MISTRI' }: { group?: SkillGroup }) {
  const skills = useSkills();

  if (skills.isPending) {
    return (
      <ul aria-busy className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="aspect-[4/3.6] animate-pulse rounded-lg bg-muted" />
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
  const list = skills.data.filter((skill) => skill.group === group);
  if (list.length === 0) {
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
      {list.map((skill) => {
        const photo = skillPhoto(skill.slug);
        return (
          <li key={skill.id}>
            <Link
              href={`/workers?skill=${skill.id}`}
              className="group flex h-full flex-col overflow-hidden rounded-lg border bg-card transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {skill.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- the admin's Cloudinary picture
                <img
                  src={skill.imageUrl}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : photo ? (
                <Image
                  src={photo}
                  alt=""
                  width={800}
                  height={600}
                  sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 45vw"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <span className="flex aspect-[4/3] w-full items-center justify-center bg-secondary text-secondary-foreground">
                  <SkillIcon name={skill.icon} className="size-10" />
                </span>
              )}
              <span className="flex items-center gap-2 p-3 sm:p-4">
                <span className="min-w-0 flex-1 text-sm font-semibold sm:text-base">
                  {skill.nameBn}
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                  aria-hidden
                />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
