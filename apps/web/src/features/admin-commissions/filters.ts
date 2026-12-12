import { COMMISSION_STATUS_LABELS, type CommissionStatus } from '@mistri/shared';

/** OVERDUE: the dues of workers who are past the due limit (the amount or the days). */
export type CommissionFilter = CommissionStatus | 'OVERDUE' | 'ALL';

export const COMMISSION_FILTERS: readonly { value: CommissionFilter; label: string }[] = [
  { value: 'DUE', label: COMMISSION_STATUS_LABELS.DUE },
  { value: 'OVERDUE', label: 'সীমা পার' },
  { value: 'PAID', label: COMMISSION_STATUS_LABELS.PAID },
  { value: 'WAIVED', label: COMMISSION_STATUS_LABELS.WAIVED },
  { value: 'ALL', label: 'সব' },
];

/** The query of GET /admin/commissions for a filter. */
export function filterParams(filter: CommissionFilter): {
  status?: CommissionStatus;
  overdueOnly?: 'true';
} {
  if (filter === 'ALL') return {};
  if (filter === 'OVERDUE') return { overdueOnly: 'true' };
  return { status: filter };
}
