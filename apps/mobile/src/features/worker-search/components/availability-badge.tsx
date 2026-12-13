import { AVAILABILITY_LABELS, type Availability } from '@mistri/shared';

import { Badge } from '@/components/ui/badge';

const TONE = {
  ONLINE: 'success',
  BUSY: 'action',
  OFFLINE: 'neutral',
  ON_LEAVE: 'neutral',
} as const satisfies Record<Availability, string>;

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  return <Badge label={AVAILABILITY_LABELS[availability]} tone={TONE[availability]} />;
}
