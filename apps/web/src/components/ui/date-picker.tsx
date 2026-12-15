'use client';

import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useState } from 'react';

import { BN_MONTHS, toBanglaDigits, todayInDhaka } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Bangladesh's week starts on Saturday. */
const WEEKDAYS = ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র'] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const toValue = (year: number, month: number, day: number) =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

function parse(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { year: +match[1]!, month: +match[2]! - 1, day: +match[3]! } : null;
}

/** "2026-12-14" → "১৪ ডিসেম্বর ২০২৬" */
function label(value: string) {
  const date = parse(value);
  return date ? toBanglaDigits(`${date.day} ${BN_MONTHS[date.month]} ${date.year}`) : '';
}

export interface DatePickerProps {
  id?: string;
  /** "YYYY-MM-DD", or "" for no date: the same value a native date input holds. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Offer a button that empties the field. */
  clearable?: boolean;
  className?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'aria-label'?: string;
}

/** A date field with a Bangla calendar, in place of the browser's "mm/dd/yyyy". */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder = 'তারিখ বাছুন',
  disabled,
  clearable = true,
  className,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const today = todayInDhaka();
  const start = parse(value) ?? parse(today)!;
  const [view, setView] = useState({ year: start.year, month: start.month });

  const openChange = (next: boolean) => {
    if (next) setView({ year: start.year, month: start.month });
    setOpen(next);
  };
  const move = (step: number) =>
    setView(({ year, month }) => {
      const m = month + step;
      return { year: year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
    });

  const days = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  // getUTCDay: Sunday 0 … Saturday 6; the grid starts on Saturday.
  const lead = (new Date(Date.UTC(view.year, view.month, 1)).getUTCDay() + 1) % 7;

  return (
    <div className={cn('relative flex', className)}>
      <PopoverPrimitive.Root open={open} onOpenChange={openChange}>
        <PopoverPrimitive.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-describedby={aria['aria-describedby']}
            aria-label={aria['aria-label']}
            data-invalid={aria['aria-invalid'] || undefined}
            className={cn(
              'flex h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-left text-base transition-colors outline-none hover:border-primary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-invalid:border-destructive md:text-sm dark:bg-input/30',
              clearable && value && 'pr-10',
            )}
          >
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className={cn('truncate', !value && 'text-muted-foreground')}>
              {value ? label(value) : placeholder}
            </span>
          </button>
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="start"
            sideOffset={6}
            className="z-50 w-72 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                aria-label="আগের মাস"
                className="flex size-9 items-center justify-center rounded-lg hover:bg-muted"
                onClick={() => move(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <p className="font-semibold" aria-live="polite">
                {BN_MONTHS[view.month]} {toBanglaDigits(view.year)}
              </p>
              <button
                type="button"
                aria-label="পরের মাস"
                className="flex size-9 items-center justify-center rounded-lg hover:bg-muted"
                onClick={() => move(1)}
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
            <div role="grid" className="grid grid-cols-7 gap-1 text-center text-sm">
              {WEEKDAYS.map((day) => (
                <span key={day} role="columnheader" className="py-1 text-xs text-muted-foreground">
                  {day}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`lead-${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const day = i + 1;
                const date = toValue(view.year, view.month, day);
                const selected = date === value;
                return (
                  <button
                    key={date}
                    type="button"
                    role="gridcell"
                    aria-selected={selected}
                    aria-label={label(date)}
                    className={cn(
                      'flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-muted',
                      date === today && 'font-bold text-primary',
                      selected && 'bg-primary text-primary-foreground hover:bg-primary/90',
                    )}
                    onClick={() => {
                      onChange(date);
                      setOpen(false);
                    }}
                  >
                    {toBanglaDigits(day)}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex justify-end border-t pt-2">
              <button
                type="button"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-primary hover:bg-muted"
                onClick={() => {
                  onChange(today);
                  setOpen(false);
                }}
              >
                আজ
              </button>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
      {clearable && value && !disabled ? (
        <button
          type="button"
          aria-label="তারিখ মুছুন"
          className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => onChange('')}
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
