import {
  COMMISSION_STATUS_LABELS,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  type Commission,
} from '@mistri/shared';

import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import { formatRate } from '../format';

const STATUS_TONES = {
  DUE: 'bg-destructive/10 text-destructive',
  PAID: 'bg-primary/10 text-primary',
  WAIVED: 'bg-muted text-muted-foreground',
} as const;

/** One commission: which job, the bill, the rate and what is owed. */
export function CommissionCard({ commission }: { commission: Commission }) {
  const waiting = commission.status === 'DUE' && commission.settlementStatus === 'PENDING';
  const rejected = commission.status === 'DUE' && commission.settlementStatus === 'REJECTED';
  return (
    <article className="flex h-full flex-col gap-1.5 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <SkillIcon name={commission.skill.icon} className="size-5 text-primary" />
          {commission.skill.nameBn}
        </h2>
        <span
          className={cn(
            'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
            waiting ? 'bg-action/15 text-foreground' : STATUS_TONES[commission.status],
          )}
        >
          {waiting ? SETTLEMENT_STATUS_LABELS.PENDING : COMMISSION_STATUS_LABELS[commission.status]}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        বিল {formatTaka(commission.baseAmount)} × {formatRate(commission.rateBps)}
      </p>
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {commission.bookingNo} · {formatDate(commission.confirmedAt)}
        </span>
        <span
          className={cn(
            'text-lg font-semibold',
            commission.status === 'DUE' ? 'text-destructive' : 'text-foreground',
          )}
        >
          <span className="sr-only">কমিশন </span>
          {formatTaka(commission.amount)}
        </span>
      </div>
      {rejected ? (
        <p className="text-sm text-destructive">
          আগের পরিশোধটা অ্যাডমিন মেলাতে পারেননি। আবার পাঠিয়ে সঠিক TrxID দিন।
        </p>
      ) : null}
    </article>
  );
}
