import type { WorkerCard as WorkerCardData } from '@/contracts';
import { BadgeCheck, BriefcaseBusiness, GraduationCap, Star } from 'lucide-react';
import Link from 'next/link';

import { Avatar } from '@/components/ui/avatar';

import { dailyRateText, experienceText, jobsText, ratingText } from '../format';

import { AvailabilityBadge } from './availability-badge';

/** One worker in a list: photo, name, skills, rating, jobs and price. Links to the profile. */
export function WorkerCard({ worker }: { worker: WorkerCardData }) {
  const rate = dailyRateText(worker.dailyRate);
  return (
    <Link
      href={`/workers/${worker.id}`}
      className="group flex h-full flex-col rounded-lg border bg-card transition-all outline-none hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex gap-4 p-4">
        <Avatar src={worker.avatarUrl} name={worker.name} className="size-16" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-base font-semibold group-hover:text-primary">
              {worker.name}
            </span>
            <BadgeCheck className="size-4 shrink-0 text-primary" aria-label="যাচাইকৃত" />
          </span>
          {worker.engineer ? (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <GraduationCap className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="truncate">{worker.engineer.degree}</span>
            </span>
          ) : null}
          <ul className="flex flex-wrap gap-1">
            {worker.skills.map((s) => (
              <li
                key={s.id}
                className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
              >
                {s.nameBn}
              </li>
            ))}
          </ul>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Star className="size-4 fill-action text-action" aria-hidden />
              <span className="font-semibold text-foreground">
                {ratingText(worker.avgRating, worker.ratingCount)}
              </span>
            </span>
            <span className="flex items-center gap-1">
              <BriefcaseBusiness className="size-3.5" aria-hidden />
              {jobsText(worker.totalJobs)}
            </span>
            <span>{experienceText(worker.experienceYears)}</span>
          </span>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t px-4 py-3">
        <AvailabilityBadge availability={worker.availability} />
        {rate ? <span className="text-base font-bold text-foreground">{rate}</span> : null}
      </div>
    </Link>
  );
}
