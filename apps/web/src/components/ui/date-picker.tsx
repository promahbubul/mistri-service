'use client';

import { CalendarDays, X } from 'lucide-react';
import { useState } from 'react';
import { bn } from 'react-day-picker/locale';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { BN_MONTHS, toBanglaDigits, todayInDhaka } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Bangladesh's week starts on Saturday. */
const SATURDAY = 6;

const pad = (n: number) => String(n).padStart(2, '0');

/** A calendar day (local midnight) → "YYYY-MM-DD". */
const toValue = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** "YYYY-MM-DD" → that calendar day at local midnight, the way the calendar holds days. */
function toDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? new Date(+match[1]!, +match[2]! - 1, +match[3]!) : undefined;
}

/** "2026-12-14" → "১৪ ডিসেম্বর ২০২৬" */
function label(value: string) {
  const date = toDate(value);
  return date
    ? toBanglaDigits(`${date.getDate()} ${BN_MONTHS[date.getMonth()]} ${date.getFullYear()}`)
    : '';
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
  const selected = toDate(value);

  return (
    <div className={cn('relative flex', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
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
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            locale={bn}
            numerals="beng"
            weekStartsOn={SATURDAY}
            captionLayout="dropdown"
            today={toDate(today)}
            selected={selected}
            defaultMonth={selected ?? toDate(today)}
            className="[--cell-size:--spacing(9)]"
            onSelect={(date) => {
              if (!date) return;
              onChange(toValue(date));
              setOpen(false);
            }}
          />
          <div className="flex justify-end border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-primary"
              onClick={() => {
                onChange(today);
                setOpen(false);
              }}
            >
              আজ
            </Button>
          </div>
        </PopoverContent>
      </Popover>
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
