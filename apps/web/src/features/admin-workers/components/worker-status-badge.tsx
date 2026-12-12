import { WORKER_STATUS_LABELS, type WorkerStatus } from '@mistri/shared';

import { cn } from '@/lib/utils';

const TONES: Record<WorkerStatus, string> = {
  PENDING_VERIFICATION: 'bg-action/15 text-foreground',
  APPROVED: 'bg-primary/10 text-primary',
  REJECTED: 'bg-destructive/10 text-destructive',
  SUSPENDED: 'bg-destructive/10 text-destructive',
  BLOCKED: 'bg-muted text-muted-foreground',
};

export function WorkerStatusBadge({ status }: { status: WorkerStatus }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        TONES[status],
      )}
    >
      {WORKER_STATUS_LABELS[status]}
    </span>
  );
}
