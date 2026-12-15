import { auditLogSchema, paginatedResponse, type AuditEntity } from '@/contracts';

import { dayRange } from '@/features/admin-bookings/actions';
import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export interface AuditFilter {
  action?: string;
  entity?: AuditEntity;
  /** One booking, worker, setting…: its whole history. Only together with `entity`. */
  entityId?: string;
  actorId?: string;
  /** Days in Dhaka, "2026-12-12", both included; empty for no limit. */
  from: string;
  to: string;
}

/** Newest first. Read only: nobody can change or delete an entry. */
export const listAuditLogs = (
  { from, to, ...filter }: AuditFilter,
  cursor: string | undefined,
  limit = PAGE_SIZE,
) =>
  apiRequest(
    {
      url: '/admin/audit-logs',
      params: {
        ...filter,
        from: dayRange(from).from,
        to: dayRange(to).to,
        cursor,
        limit,
      },
    },
    paginatedResponse(auditLogSchema),
  );
