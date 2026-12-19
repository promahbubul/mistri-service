import { adminReviewSchema, dataResponse, paginatedResponse } from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

/** undefined = no filter. */
export interface AdminReviewFilter {
  rating: number | undefined;
  hidden: boolean | undefined;
}

export const adminReviewsApi = {
  /** Newest first, hidden ones included. */
  list: (filter: AdminReviewFilter, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      { url: '/admin/reviews', params: { ...filter, cursor, limit } },
      paginatedResponse(adminReviewSchema),
    ),
  /** A hidden review is not public and does not count in the worker's rating. */
  setHidden: async ({ id, hidden }: { id: string; hidden: boolean }) =>
    (
      await apiRequest(
        { url: `/admin/reviews/${id}`, method: 'PATCH', data: { hidden } },
        dataResponse(adminReviewSchema),
      )
    ).data,
};
