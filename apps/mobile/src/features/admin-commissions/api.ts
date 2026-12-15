import {
  adminCommissionSchema,
  adminCommissionsResponseSchema,
  dataResponse,
  type WaiveCommissionBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

import { filterParams, type CommissionFilter } from './filters';

const PAGE_SIZE = 20;

export const adminCommissionsApi = {
  /** Newest first; the totals in `meta` cover every row of the filter, not only this page. */
  list: async (
    filter: CommissionFilter,
    workerId: string | undefined,
    cursor: string | undefined,
  ) =>
    apiRequest(
      {
        url: '/admin/commissions',
        params: { ...filterParams(filter), workerId, cursor, limit: PAGE_SIZE },
      },
      adminCommissionsResponseSchema,
    ),
  /** The worker owes nothing for this job any more. The reason goes to the audit log. */
  waive: async ({ id, ...body }: WaiveCommissionBody & { id: string }) =>
    (
      await apiRequest(
        { url: `/admin/commissions/${encodeURIComponent(id)}/waive`, method: 'POST', data: body },
        dataResponse(adminCommissionSchema),
      )
    ).data,
};
