import { BOOKING_STATUS_LABELS, type BookingStatus } from '@mistri/shared';

import { Badge } from '@/components/ui/badge';

const TONES: Record<BookingStatus, 'success' | 'action' | 'danger' | 'neutral'> = {
  PENDING: 'neutral',
  ASSIGNED: 'action',
  ACCEPTED: 'success',
  IN_PROGRESS: 'action',
  COMPLETED: 'success',
  CONFIRMED: 'success',
  DISPUTED: 'danger',
  CANCELLED: 'neutral',
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge label={BOOKING_STATUS_LABELS[status]} tone={TONES[status]} />;
}
