'use client';

import type { Skill } from '@/contracts';
import { Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { SEARCH_MAX_LENGTH, type ProductFilters } from '../filters';

const chip = (selected: boolean) =>
  cn(
    'h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
    selected
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card hover:border-primary',
  );

export function ProductFiltersBar({
  filters,
  skills,
  onChange,
}: {
  filters: ProductFilters;
  skills: Skill[];
  onChange: (change: Partial<ProductFilters>) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <form
        // A new key refills the box when the search changes elsewhere (back button, cleared filters).
        key={filters.q ?? ''}
        role="search"
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = new FormData(event.currentTarget).get('q');
          onChange({ q: typeof text === 'string' ? text.trim() || undefined : undefined });
        }}
      >
        <Input
          name="q"
          type="search"
          defaultValue={filters.q ?? ''}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="পণ্যের নাম, যেমন তার"
          aria-label="পণ্যের নাম"
          className="h-11 bg-card"
        />
        <Button type="submit" className="h-11 px-4">
          <Search aria-hidden />
          খুঁজুন
        </Button>
      </form>

      <div
        role="group"
        aria-label="কাজের বিভাগ"
        className="scroll-row -mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
      >
        <button
          type="button"
          aria-pressed={filters.skill === undefined}
          className={chip(filters.skill === undefined)}
          onClick={() => onChange({ skill: undefined })}
        >
          সব বিভাগ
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

      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="size-5 accent-primary"
          checked={filters.inStockOnly}
          onChange={(event) => onChange({ inStockOnly: event.target.checked })}
        />
        শুধু স্টকে আছে এমন পণ্য
      </label>
    </div>
  );
}
