import { AVAILABILITY_LABELS, type Availability } from '@mistri/shared';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const TONE: Record<Availability, string> = {
  ONLINE: 'bg-primary/10 text-primary',
  BUSY: 'bg-action/15 text-action-foreground',
  OFFLINE: 'bg-muted text-muted-foreground',
  ON_LEAVE: 'bg-muted text-muted-foreground',
};

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  return (
    <Badge variant="secondary" className={cn(TONE[availability])}>
      {AVAILABILITY_LABELS[availability]}
    </Badge>
  );
}
