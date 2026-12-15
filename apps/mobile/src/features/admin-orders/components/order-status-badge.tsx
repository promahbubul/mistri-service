import { ORDER_STATUS_LABELS, type OrderStatus } from '@/contracts';

import { Badge } from '@/components/ui/badge';

const TONES = {
  PLACED: 'neutral',
  CONFIRMED: 'success',
  READY_FOR_PICKUP: 'action',
  OUT_FOR_DELIVERY: 'action',
  DELIVERED: 'success',
  CANCELLED: 'neutral',
} as const satisfies Record<OrderStatus, string>;

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge label={ORDER_STATUS_LABELS[status]} tone={TONES[status]} />;
}
