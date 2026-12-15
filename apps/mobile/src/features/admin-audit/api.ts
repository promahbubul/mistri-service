import { auditLogSchema, paginatedResponse, type AuditEntity } from '@/contracts';

import { dayRange } from '@/features/admin-bookings/actions';
import { apiClient, apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export interface AuditFilter {
  action?: string;
  entity?: AuditEntity;
  /** One booking, worker, setting…: its whole history. Only together with `entity`. */
  entityId?: string;
  actorId?: string;
  /** One day in Dhaka, "2026-12-12"; empty for no limit. */
  day: string;
}

/** Newest first. Read only: nobody can change or delete an entry. */
export const listAuditLogs = ({ day, ...filter }: AuditFilter, cursor: string | undefined) =>
  apiRequest(
    { url: '/admin/audit-logs', params: { ...filter, ...dayRange(day), cursor, limit: PAGE_SIZE } },
    paginatedResponse(auditLogSchema),
    apiClient,
  );
