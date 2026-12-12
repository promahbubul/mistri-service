import type { WorkerCard as WorkerCardData } from '@mistri/shared';
import { BadgeCheck, Star } from 'lucide-react';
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
      className="flex gap-3 rounded-xl border bg-card p-4 outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Avatar src={worker.avatarUrl} name={worker.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1">
          <span className="truncate font-semibold">{worker.name}</span>
          <BadgeCheck className="size-4 shrink-0 text-primary" aria-label="যাচাইকৃত" />
        </span>
        <span className="truncate text-sm text-muted-foreground">
          {worker.skills.map((s) => s.nameBn).join(' · ')}
        </span>
        <span className="flex flex-wrap items-center gap-1 text-sm">
          <Star className="size-3.5 fill-action text-action" aria-hidden />
          <span className="font-semibold">{ratingText(worker.avgRating, worker.ratingCount)}</span>
          <span className="text-muted-foreground">
            · {jobsText(worker.totalJobs)} · {experienceText(worker.experienceYears)}
          </span>
        </span>
        <span className="mt-1 flex items-center gap-2">
          <AvailabilityBadge availability={worker.availability} />
          {rate ? <span className="ml-auto text-sm font-semibold text-primary">{rate}</span> : null}
        </span>
      </div>
    </Link>
  );
}
