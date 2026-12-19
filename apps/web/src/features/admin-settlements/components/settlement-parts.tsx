import { SETTLEMENT_STATUS_LABELS, type SettlementStatus } from '@/contracts';

import { Badge } from '@/components/ui/badge';

const TONES: Record<SettlementStatus, string> = {
  PENDING: 'bg-action/15 text-foreground',
  VERIFIED: 'bg-primary/10 text-primary',
  REJECTED: 'bg-destructive/10 text-destructive',
};

export function SettlementStatusBadge({ status }: { status: SettlementStatus }) {
  return (
    <Badge variant="secondary" className={TONES[status]}>
      {SETTLEMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
