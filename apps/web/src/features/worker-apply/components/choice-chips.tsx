import { toBanglaDigits } from '@mistri/shared';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface Choice {
  id: number;
  label: string;
  icon?: ReactNode;
}

/** Pick several, up to `max`; once full, the rest are disabled until one is removed. */
export function ChoiceChips({
  choices,
  value,
  onChange,
  max,
  label,
}: {
  choices: Choice[];
  value: number[];
  onChange: (ids: number[]) => void;
  max: number;
  /** Accessible name of the group. */
  label: string;
}) {
  const full = value.length >= max;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {choices.map((choice) => {
        const selected = value.includes(choice.id);
        return (
          <button
            key={choice.id}
            type="button"
            aria-pressed={selected}
            disabled={!selected && full}
            onClick={() =>
              onChange(selected ? value.filter((id) => id !== choice.id) : [...value, choice.id])
            }
            className={cn(
              'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {selected ? <Check className="size-4" aria-hidden /> : choice.icon}
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}

/** "২/৫টা বাছা হয়েছে", or the validation message. */
export function ChoiceCount({
  id,
  count,
  max,
  error,
}: {
  id: string;
  count: number;
  max: number;
  error?: string;
}) {
  return (
    <p
      id={id}
      aria-live="polite"
      className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}
    >
      {error ??
        `${toBanglaDigits(count)}/${toBanglaDigits(max)}টা বাছা হয়েছে${count >= max ? ' (আর বাছা যাবে না)' : ''}`}
    </p>
  );
}
