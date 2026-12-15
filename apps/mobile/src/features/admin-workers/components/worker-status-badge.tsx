import { WORKER_STATUS_LABELS, type WorkerStatus } from '@/contracts';

import { Badge } from '@/components/ui/badge';

const TONES = {
  PENDING_VERIFICATION: 'action',
  APPROVED: 'success',
  REJECTED: 'danger',
  SUSPENDED: 'danger',
  BLOCKED: 'neutral',
} as const satisfies Record<WorkerStatus, string>;

export function WorkerStatusBadge({ status }: { status: WorkerStatus }) {
  return <Badge label={WORKER_STATUS_LABELS[status]} tone={TONES[status]} />;
}
