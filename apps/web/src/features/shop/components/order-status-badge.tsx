import { ORDER_STATUS_LABELS, type OrderStatus } from '@mistri/shared';

import { cn } from '@/lib/utils';

const TONES: Record<OrderStatus, string> = {
  PLACED: 'bg-muted text-muted-foreground',
  CONFIRMED: 'bg-primary/10 text-primary',
  READY_FOR_PICKUP: 'bg-action/15 text-foreground',
  OUT_FOR_DELIVERY: 'bg-action/15 text-foreground',
  DELIVERED: 'bg-primary/10 text-primary',
  CANCELLED: 'bg-muted text-muted-foreground',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        TONES[status],
      )}
    >
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}
