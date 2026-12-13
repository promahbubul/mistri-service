import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

export type StatTone = 'default' | 'waiting' | 'danger';

/**
 * One number on a dashboard: what it counts, the number, and its icon. With `href` the tile opens
 * the page behind the number. `waiting` (orange) asks for the reader's action; `danger` is money due.
 */
export function StatTile({
  label,
  value,
  icon: Icon,
  href,
  tone = 'default',
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  href?: string;
  tone?: StatTone;
}) {
  const content = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-md',
            tone === 'waiting' && 'bg-action/15 text-action-foreground dark:text-action',
            tone === 'danger' && 'bg-destructive/10 text-destructive',
            tone === 'default' && 'bg-secondary text-secondary-foreground',
          )}
        >
          <Icon className="size-[1.125rem]" aria-hidden />
        </span>
      </span>
      <span
        className={cn(
          'text-2xl font-bold tracking-tight break-words',
          tone === 'danger' && 'text-destructive',
        )}
      >
        {value}
      </span>
    </>
  );
  const box = cn(
    'relative flex h-full flex-col gap-2 overflow-hidden rounded-lg border bg-card p-4',
    tone === 'waiting' && 'border-l-4 border-l-action',
    tone === 'danger' && 'border-l-4 border-l-destructive',
  );
  return href ? (
    <Link
      href={href}
      aria-label={`${label}: ${value}`}
      className={cn(
        box,
        'transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
        tone === 'waiting' && 'hover:border-l-action',
        tone === 'danger' && 'hover:border-l-destructive',
      )}
    >
      {content}
    </Link>
  ) : (
    <div className={box}>{content}</div>
  );
}
