import { COMPLAINT_STATUS_LABELS, type Complaint, type ComplaintStatus } from '@mistri/shared';

import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/format';

const TONES: Record<ComplaintStatus, string> = {
  OPEN: 'bg-destructive/10 text-destructive',
  IN_REVIEW: 'bg-action/15 text-foreground',
  RESOLVED: 'bg-primary/10 text-primary',
  REJECTED: 'bg-muted text-muted-foreground',
};

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  return (
    <Badge variant="secondary" className={TONES[status]}>
      {COMPLAINT_STATUS_LABELS[status]}
    </Badge>
  );
}

/** The admin's decision, once there is one. Only admins are told whose it was. */
export function ComplaintResolution({
  complaint: { resolution, resolvedAt },
  resolvedBy,
}: {
  complaint: Pick<Complaint, 'resolution' | 'resolvedAt'>;
  resolvedBy?: string | null;
}) {
  if (!resolution) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-muted px-4 py-3">
      <p className="text-sm font-semibold">সিদ্ধান্ত</p>
      <p className="break-words whitespace-pre-line">{resolution}</p>
      {resolvedAt ? (
        <p className="text-sm text-muted-foreground">
          {formatDateTime(resolvedAt)}
          {resolvedBy ? ` · ${resolvedBy}` : ''}
        </p>
      ) : null}
    </div>
  );
}
