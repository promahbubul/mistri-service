import {
  canWaiveCommission,
  formatPhoneLocal,
  formatTaka,
  type AdminCommission,
} from '@/contracts';

import { Button } from '@/components/ui/button';
import { CommissionStatusBadge } from '@/features/commissions/components/commission-status-badge';
import { formatRate } from '@/features/commissions/format';
import { formatDate } from '@/lib/format';

import { WaiveForm } from './waive-form';

/** One commission with who owes it. `onWorker` narrows the list to them (absent once narrowed). */
export function AdminCommissionCard({
  commission,
  onWorker,
}: {
  commission: AdminCommission;
  onWorker?: (worker: AdminCommission['worker']) => void;
}) {
  const { worker } = commission;
  return (
    <article className="flex flex-col gap-3 rounded-xl bg-card shadow-soft p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold break-words">{worker.name ?? 'নাম দেওয়া নেই'}</h2>
          <p className="text-sm text-muted-foreground">
            {worker.workerCode ? `${worker.workerCode} · ` : ''}
            <a href={`tel:${worker.phone}`} className="underline-offset-4 hover:underline">
              {formatPhoneLocal(worker.phone)}
            </a>
          </p>
        </div>
        <CommissionStatusBadge commission={commission} />
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="text-sm text-muted-foreground">
          <p>
            {commission.skill.nameBn} · {commission.bookingNo}
          </p>
          <p>{formatDate(commission.confirmedAt)}</p>
          <p>
            বিল {formatTaka(commission.baseAmount)} × {formatRate(commission.rateBps)}
          </p>
        </div>
        <p className="text-xl font-bold">
          <span className="sr-only">কমিশন </span>
          {formatTaka(commission.amount)}
        </p>
      </div>
      {commission.status === 'DUE' && commission.settlementStatus === 'REJECTED' ? (
        <p className="text-sm text-destructive">আগের পরিশোধটা প্রত্যাখ্যান হয়েছে।</p>
      ) : null}
      {onWorker ? (
        <Button
          variant="link"
          className="h-auto w-fit p-0"
          aria-label={`${worker.name ?? formatPhoneLocal(worker.phone)}-এর সব কমিশন দেখুন`}
          onClick={() => onWorker(worker)}
        >
          এই মিস্ত্রীর সব কমিশন
        </Button>
      ) : null}
      {canWaiveCommission(commission) ? <WaiveForm commission={commission} /> : null}
    </article>
  );
}
