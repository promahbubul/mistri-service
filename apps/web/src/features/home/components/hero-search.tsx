'use client';

import { MapPin, Search, Wrench } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { areaRows } from '@/features/worker-search/area-rows';
import { searchFromFilters } from '@/features/worker-search/filters';
import { useAreas, useSkills } from '@/features/worker-search/hooks';

const field =
  'h-12 w-full appearance-none rounded-md border border-input bg-background pr-3 pl-10 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60';

/** "কী কাজ, কোথায়": opens the worker list with both filters set. Either may be left as "সব". */
export function HeroSearch() {
  const router = useRouter();
  const skills = useSkills();
  const areas = useAreas();
  const rows = useMemo(() => areaRows(areas.data ?? []), [areas.data]);
  const [skill, setSkill] = useState('');
  const [area, setArea] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const search = searchFromFilters({
      skill: skill ? Number(skill) : undefined,
      area: area ? Number(area) : undefined,
      onlineOnly: false,
      sort: 'rating',
    });
    router.push(`/workers${search}`);
  };

  return (
    <form
      onSubmit={onSubmit}
      aria-label="মিস্ত্রী খুঁজুন"
      className="grid gap-2 rounded-lg border bg-card p-2 shadow-raised sm:grid-cols-[1fr_1fr_auto]"
    >
      <label className="relative">
        <span className="sr-only">কী কাজ</span>
        <Wrench
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <select
          className={field}
          value={skill}
          disabled={!skills.data}
          onChange={(e) => setSkill(e.target.value)}
        >
          <option value="">কোন মিস্ত্রী বা সেবা প্রয়োজন</option>
          {skills.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameBn}
            </option>
          ))}
        </select>
      </label>
      <label className="relative">
        <span className="sr-only">এলাকা</span>
        <MapPin
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <select
          className={field}
          value={area}
          disabled={!areas.data}
          onChange={(e) => setArea(e.target.value)}
        >
          <option value="">আপনার এলাকা নির্বাচন করুন</option>
          {rows.map(({ area: a, depth }) => (
            <option key={a.id} value={a.id}>
              {'   '.repeat(depth)}
              {a.nameBn}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" variant="action" className="h-12 px-6 text-base font-semibold">
        <Search className="size-5" aria-hidden />
        মিস্ত্রী খুঁজুন
      </Button>
    </form>
  );
}
