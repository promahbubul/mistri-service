import {
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  type EarningsResponse,
} from '@mistri/shared';

import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_TONES = {
  PENDING: 'bg-action/15 text-foreground',
  VERIFIED: 'bg-primary/10 text-primary',
  REJECTED: 'bg-destructive/10 text-destructive',
} as const;

/** Commission payments the worker sent in this period, newest first. */
export function PaymentList({ payments }: { payments: EarningsResponse['payments'] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">কমিশন পরিশোধের হিসাব</h2>
      {payments.length === 0 ? (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          এই সময়ে কোনো কমিশন পরিশোধ পাঠাননি।
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {payments.map((payment) => (
            <li key={payment.id} className="flex flex-col gap-1 rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-semibold">{formatTaka(payment.amount)}</span>
                <span
                  className={cn(
                    'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
                    STATUS_TONES[payment.status],
                  )}
                >
                  {SETTLEMENT_STATUS_LABELS[payment.status]}
                </span>
              </div>
              <p className="text-sm break-words text-muted-foreground">
                {PAYMENT_METHOD_LABELS[payment.method]}
                {payment.trxId ? ` · TrxID ${payment.trxId}` : ''}
              </p>
              <p className="text-sm text-muted-foreground">
                পাঠিয়েছেন {formatDate(payment.createdAt)}
                {payment.status === 'VERIFIED' && payment.verifiedAt
                  ? ` · যাচাই হয়েছে ${formatDate(payment.verifiedAt)}`
                  : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
