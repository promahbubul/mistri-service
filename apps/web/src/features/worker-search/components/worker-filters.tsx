'use client';

import { buildAreaTree, WORKER_SORTS, type Area, type AreaNode, type Skill } from '@mistri/shared';
import { MapPin } from 'lucide-react';
import { useMemo } from 'react';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

import { SORT_LABELS, type WorkerFilters } from '../filters';

/** Parents before children; children are indented in the <select> with spaces. */
function flatten(nodes: AreaNode[], depth = 0): { area: Area; depth: number }[] {
  return nodes.flatMap((node) => [{ area: node, depth }, ...flatten(node.children, depth + 1)]);
}

const chip = (selected: boolean) =>
  cn(
    'h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
    selected
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card hover:border-primary',
  );

const select =
  'h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm';

export function WorkerFiltersBar({
  filters,
  skills,
  areas,
  onChange,
}: {
  filters: WorkerFilters;
  skills: Skill[];
  areas: Area[];
  onChange: (change: Partial<WorkerFilters>) => void;
}) {
  const areaRows = useMemo(() => flatten(buildAreaTree(areas)), [areas]);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="area" className="flex items-center gap-1">
            <MapPin className="size-4 text-primary" aria-hidden />
            এলাকা
          </Label>
          <select
            id="area"
            className={select}
            value={filters.area ?? ''}
            onChange={(e) =>
              onChange({ area: e.target.value ? Number(e.target.value) : undefined })
            }
          >
            <option value="">সব এলাকা</option>
            {areaRows.map(({ area, depth }) => (
              <option key={area.id} value={area.id}>
                {'   '.repeat(depth)}
                {area.nameBn}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sort">সাজান</Label>
          <select
            id="sort"
            className={select}
            value={filters.sort}
            onChange={(e) =>
              onChange({ sort: WORKER_SORTS.find((s) => s === e.target.value) ?? 'rating' })
            }
          >
            {WORKER_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        role="group"
        aria-label="কাজের বিভাগ"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
      >
        <button
          type="button"
          aria-pressed={filters.skill === undefined}
          className={chip(filters.skill === undefined)}
          onClick={() => onChange({ skill: undefined })}
        >
          সব কাজ
        </button>
        {skills.map((skill) => (
          <button
            key={skill.id}
            type="button"
            aria-pressed={filters.skill === skill.id}
            className={chip(filters.skill === skill.id)}
            onClick={() => onChange({ skill: skill.id })}
          >
            {skill.nameBn}
          </button>
        ))}
      </div>

      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="size-5 accent-primary"
          checked={filters.onlineOnly}
          onChange={(e) => onChange({ onlineOnly: e.target.checked })}
        />
        শুধু অনলাইন মিস্ত্রী
      </label>
    </div>
  );
}
