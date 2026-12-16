'use client';

import { toBanglaDigits, type WorkerProfile as WorkerProfileData } from '@/contracts';
import { ArrowLeft, BadgeCheck, CalendarPlus, MapPin, Star, UserX } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';

import { dailyRateText, experienceText, ratingText } from '../format';
import { useWorkerProfile } from '../hooks';

import { AvailabilityBadge } from './availability-badge';
import { EngineerInfo } from './engineer-info';
import { SkillIcon } from './skill-icon';
import { WorkerReviews } from './worker-reviews';

/** Public worker profile: who they are, what they do, their work and what customers say. */
export function WorkerProfile({ id }: { id: string }) {
  const profile = useWorkerProfile(id);

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/workers"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব মিস্ত্রী
      </Link>
      {profile.isPending ? (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">লোড হচ্ছে…</span>
        </div>
      ) : profile.isError ? (
        <Card>
          {toApiError(profile.error).status === 404 ? (
            <EmptyState
              icon={UserX}
              title="এই মিস্ত্রীকে পাওয়া যায়নি"
              description="প্রোফাইলটি হয়তো সরানো হয়েছে। অন্য মিস্ত্রী খুঁজে দেখুন।"
            />
          ) : (
            <ErrorState
              message={toApiError(profile.error).message}
              onRetry={() => void profile.refetch()}
              retrying={profile.isRefetching}
            />
          )}
        </Card>
      ) : (
        // Summary first, so phones see the name and price on top; on wide screens it moves right.
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
          <Summary worker={profile.data} />
          <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
            <Details worker={profile.data} />
            <Portfolio worker={profile.data} />
            <WorkerReviews workerId={profile.data.id} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The booking form with this worker asked for (and the skill, when there is only one). */
function bookHref(worker: WorkerProfileData): string {
  const params = new URLSearchParams({ worker: worker.id });
  if (worker.skills.length === 1 && worker.skills[0]) {
    params.set('skill', String(worker.skills[0].id));
  }
  return `/book?${params.toString()}`;
}

function Summary({ worker }: { worker: WorkerProfileData }) {
  const rate = dailyRateText(worker.dailyRate);
  return (
    <Card className="lg:sticky lg:top-20 lg:col-start-2">
      <CardContent className="flex flex-col items-center gap-3 text-center">
        <Avatar
          src={worker.avatarUrl}
          name={worker.name}
          className="size-24 rounded-2xl text-3xl"
        />
        <h1 className="text-2xl font-bold">{worker.name}</h1>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="flex items-center gap-1 text-sm font-semibold text-primary">
            <BadgeCheck className="size-4" aria-hidden />
            যাচাইকৃত · {worker.workerCode}
          </span>
          <AvailabilityBadge availability={worker.availability} />
        </div>
        <dl className="grid w-full grid-cols-3 border-y py-3">
          <div>
            <dd className="flex items-center justify-center gap-1 text-lg font-semibold">
              <Star className="size-4 fill-action text-action" aria-hidden />
              {ratingText(worker.avgRating, worker.ratingCount)}
            </dd>
            <dt className="text-xs text-muted-foreground">
              {worker.ratingCount ? `${toBanglaDigits(worker.ratingCount)}টি রেটিং` : 'রেটিং'}
            </dt>
          </div>
          <div>
            <dd className="text-lg font-semibold">{toBanglaDigits(worker.totalJobs)}</dd>
            <dt className="text-xs text-muted-foreground">সম্পন্ন কাজ</dt>
          </div>
          <div>
            <dd className="text-lg font-semibold">{toBanglaDigits(worker.experienceYears)}</dd>
            <dt className="text-xs text-muted-foreground">বছর অভিজ্ঞতা</dt>
          </div>
        </dl>
        {rate ? (
          <p className="text-xl font-semibold text-primary">{rate}</p>
        ) : (
          <p className="text-muted-foreground">দাম কাজ দেখে ঠিক হবে</p>
        )}
        <Button asChild variant="action" size="lg" className="h-11 w-full text-base">
          {/* Signed out: proxy.ts sends them to login first, then back here. */}
          <Link href={bookHref(worker)}>
            <CalendarPlus aria-hidden />
            বুক করুন
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function Details({ worker }: { worker: WorkerProfileData }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">দক্ষতা</h2>
          <ul className="flex flex-wrap gap-2">
            {worker.skills.map((skill) => (
              <li
                key={skill.id}
                className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-sm"
              >
                <SkillIcon name={skill.icon} className="size-4 text-primary" />
                {skill.nameBn}
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">কাজের এলাকা</h2>
          <ul className="flex flex-wrap gap-2">
            {worker.areas.map((area) => (
              <li
                key={area.id}
                className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-sm"
              >
                <MapPin className="size-4 text-primary" aria-hidden />
                {area.nameBn}
              </li>
            ))}
          </ul>
        </section>
        {worker.engineer ? <EngineerInfo engineer={worker.engineer} /> : null}
        {worker.bio ? (
          <section className="flex flex-col gap-1">
            <h2 className="font-semibold">পরিচিতি</h2>
            <p className="leading-relaxed">{worker.bio}</p>
          </section>
        ) : null}
        {worker.training ? (
          <p className="text-muted-foreground">প্রশিক্ষণ: {worker.training}</p>
        ) : null}
        {worker.contractNote ? (
          <p className="text-muted-foreground">{worker.contractNote}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {experienceText(worker.experienceYears)} · সদস্য {formatDate(worker.approvedAt)} থেকে
        </p>
      </CardContent>
    </Card>
  );
}

export function Portfolio({ worker }: { worker: Pick<WorkerProfileData, 'portfolio'> }) {
  const images = worker.portfolio.filter((item) => item.mediaType === 'IMAGE');
  if (images.length === 0) return null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <h2 className="font-semibold">কাজের ছবি</h2>
        <ul className="grid grid-cols-3 gap-2">
          {images.map((item) => (
            <li key={item.id}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary sizes it */}
              <img
                src={item.url}
                alt={item.caption ?? 'কাজের ছবি'}
                className="aspect-square w-full rounded-lg object-cover"
                loading="lazy"
              />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
