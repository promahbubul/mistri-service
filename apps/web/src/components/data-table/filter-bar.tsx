'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** One line above a list: search, then filters, then "ফিল্টার মুছুন" once anything is set. */
export function FilterBar({
  children,
  onClear,
  className,
}: {
  children: ReactNode;
  /** Shown only while a filter is set. */
  onClear?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {children}
      {onClear ? (
        <button
          type="button"
          className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={onClear}
        >
          <X className="size-4" aria-hidden />
          ফিল্টার মুছুন
        </button>
      ) : null}
    </div>
  );
}

/**
 * A filter as a dropdown. Each choice reads "শপে: চালু", so the closed box still says what it
 * filters; the first choice is "সব".
 */
export function FilterSelect<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
  allText = 'সব',
  className,
}: {
  label: string;
  value: T | undefined;
  options: readonly (readonly [T, string])[];
  onChange: (value: T | undefined) => void;
  allText?: string;
  className?: string;
}) {
  const index = options.findIndex(([option]) => option === value);
  return (
    <Select
      aria-label={label}
      className={cn(
        'w-auto min-w-36 flex-1 pr-8 sm:flex-none',
        index >= 0 && 'border-primary text-primary',
        className,
      )}
      value={index}
      onChange={(event) => {
        const next = Number(event.target.value);
        onChange(next >= 0 ? options[next]?.[0] : undefined);
      }}
    >
      <option value={-1}>
        {label}: {allText}
      </option>
      {options.map(([option, text], i) => (
        <option key={String(option)} value={i}>
          {label}: {text}
        </option>
      ))}
    </Select>
  );
}

/** The main filter of a list (its status) as tabs; "সব" comes first. */
export function StatusTabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: readonly (readonly [T, string])[];
  onChange: (value: T | undefined) => void;
}) {
  const tabs: readonly (readonly [T | undefined, string])[] = [[undefined, 'সব'], ...options];
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-1 flex gap-1 overflow-x-auto border-b px-1 [scrollbar-width:none]"
    >
      {tabs.map(([option, text]) => {
        const selected = option === value;
        return (
          <button
            key={option ?? 'ALL'}
            type="button"
            aria-pressed={selected}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              selected
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
            onClick={() => onChange(option)}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
