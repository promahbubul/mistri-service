import { dataResponse, earningsResponseSchema, type EarningsQuery } from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const earningsApi = {
  /** Totals, one row per month and commission payments sent. No dates = this Dhaka month. */
  report: async (query: EarningsQuery) =>
    (
      await apiRequest(
        { url: '/workers/me/earnings', params: query },
        dataResponse(earningsResponseSchema),
      )
    ).data,
};
