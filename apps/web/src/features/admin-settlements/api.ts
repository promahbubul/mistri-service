import {
  adminCommissionsResponseSchema,
  adminSettlementSchema,
  dataResponse,
  paginatedResponse,
  type ReviewSettlementBody,
  type SettlementStatus,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;
/** The most rows the api gives at once. */
const MAX_PAGE_SIZE = 100;

export const adminSettlementsApi = {
  /** Every worker's payments, newest first. */
  list: async (
    status: SettlementStatus | undefined,
    cursor: string | undefined,
    limit = PAGE_SIZE,
  ) =>
    apiRequest(
      { url: '/admin/settlements', params: { status, cursor, limit } },
      paginatedResponse(adminSettlementSchema),
    ),
  get: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/settlements/${encodeURIComponent(id)}` },
        dataResponse(adminSettlementSchema),
      )
    ).data,
  /** VERIFIED pays the commissions it covers; REJECTED (with a note) leaves them due. */
  review: async ({ id, ...body }: ReviewSettlementBody & { id: string }) =>
    (
      await apiRequest(
        { url: `/admin/settlements/${id}/review`, method: 'POST', data: body },
        dataResponse(adminSettlementSchema),
      )
    ).data,
  /**
   * The worker's newest commissions. A settlement only has the worker's id and the commission ids;
   * these rows say which jobs the money is for.
   */
  workerCommissions: async (workerId: string) =>
    (
      await apiRequest(
        { url: '/admin/commissions', params: { workerId, limit: MAX_PAGE_SIZE } },
        adminCommissionsResponseSchema,
      )
    ).data,
};
