import {
  COMMISSION_STATUS_LABELS,
  SETTLEMENT_STATUS_LABELS,
  type Commission,
} from '@mistri/shared';

import { cn } from '@/lib/utils';

const STATUS_TONES = {
  DUE: 'bg-destructive/10 text-destructive',
  PAID: 'bg-primary/10 text-primary',
  WAIVED: 'bg-muted text-muted-foreground',
} as const;

/** The commission's status; a due one whose payment the admin has not checked yet says so. */
export function CommissionStatusBadge({
  commission,
}: {
  commission: Pick<Commission, 'status' | 'settlementStatus'>;
}) {
  const waiting = commission.status === 'DUE' && commission.settlementStatus === 'PENDING';
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        waiting ? 'bg-action/15 text-foreground' : STATUS_TONES[commission.status],
      )}
    >
      {waiting ? SETTLEMENT_STATUS_LABELS.PENDING : COMMISSION_STATUS_LABELS[commission.status]}
    </span>
  );
}
