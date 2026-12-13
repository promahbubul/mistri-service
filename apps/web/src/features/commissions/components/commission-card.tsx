import { formatTaka, type Commission } from '@mistri/shared';

import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import { formatRate } from '../format';

import { CommissionStatusBadge } from './commission-status-badge';

/** One commission: which job, the bill, the rate and what is owed. */
export function CommissionCard({ commission }: { commission: Commission }) {
  const rejected = commission.status === 'DUE' && commission.settlementStatus === 'REJECTED';
  return (
    <article className="flex h-full flex-col gap-1.5 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <SkillIcon name={commission.skill.icon} className="size-5 text-primary" />
          {commission.skill.nameBn}
        </h2>
        <CommissionStatusBadge commission={commission} />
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
