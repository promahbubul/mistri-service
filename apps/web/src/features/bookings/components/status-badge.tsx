import { BOOKING_STATUS_LABELS, type BookingStatus } from '@mistri/shared';

import { cn } from '@/lib/utils';

const TONES: Record<BookingStatus, string> = {
  PENDING: 'bg-muted text-muted-foreground',
  ASSIGNED: 'bg-action/15 text-foreground',
  ACCEPTED: 'bg-primary/10 text-primary',
  IN_PROGRESS: 'bg-action/15 text-foreground',
  COMPLETED: 'bg-primary/10 text-primary',
  CONFIRMED: 'bg-primary/10 text-primary',
  DISPUTED: 'bg-destructive/10 text-destructive',
  CANCELLED: 'bg-muted text-muted-foreground',
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        TONES[status],
      )}
    >
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}
