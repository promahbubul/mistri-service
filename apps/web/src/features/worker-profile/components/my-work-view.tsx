'use client';

import { formatTaka, toBanglaDigits, type MyWorkerProfile } from '@mistri/shared';
import { MapPin, Pencil } from 'lucide-react';
import Link from 'next/link';

import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useMyWorkerProfile } from '@/features/worker-apply/hooks';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';

import { PortfolioSection } from './portfolio-section';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-line">{value}</dd>
    </div>
  );
}

const pill =
  'inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium';

function Details({ worker }: { worker: MyWorkerProfile }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">দক্ষতা ও তথ্য</h2>
          <Button asChild variant="outline" className="h-10">
            <Link href="/my-work/edit">
              <Pencil aria-hidden />
              তথ্য বদলান
            </Link>
          </Button>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-muted-foreground">কাজের বিভাগ</p>
          <ul className="flex flex-wrap gap-2">
            {worker.skills.map((skill) => (
              <li key={skill.id} className={pill}>
                <SkillIcon name={skill.icon} className="size-4 text-primary" />
                {skill.nameBn}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-muted-foreground">কাজের এলাকা</p>
          <ul className="flex flex-wrap gap-2">
            {worker.areas.map((area) => (
              <li key={area.id} className={pill}>
                <MapPin className="size-4 text-primary" aria-hidden />
                {area.nameBn}
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Row label="অভিজ্ঞতা" value={`${toBanglaDigits(worker.experienceYears)} বছর`} />
          <Row
            label="দৈনিক মজুরি"
            value={
              worker.dailyRate === null ? 'আলোচনা সাপেক্ষে' : `${formatTaka(worker.dailyRate)}/দিন`
            }
          />
          {worker.contractNote ? <Row label="চুক্তিতে কাজ" value={worker.contractNote} /> : null}
          {worker.training ? <Row label="প্রশিক্ষণ" value={worker.training} /> : null}
          {worker.bio ? <Row label="নিজের সম্পর্কে" value={worker.bio} /> : null}
        </dl>
      </CardContent>
    </Card>
  );
}

/** "আমার দক্ষতা ও কাজের ছবি": what customers see, and where the worker changes it. */
export function MyWorkView() {
  const profile = useMyWorkerProfile(true);
  if (profile.isPending)
    return <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted" />;
  if (profile.isError) {
    return (
      <ErrorState
        message={toApiError(profile.error).message}
        onRetry={() => void profile.refetch()}
        retrying={profile.isRefetching}
      />
    );
  }
  return (
    <>
      <Details worker={profile.data} />
      <PortfolioSection items={profile.data.portfolio} />
    </>
  );
}
