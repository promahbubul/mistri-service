import {
  adminComplaintSchema,
  dataResponse,
  paginatedResponse,
  type ComplaintStatus,
  type UpdateComplaintBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export const adminComplaintsApi = {
  /** Newest first. */
  list: async (
    status: ComplaintStatus | undefined,
    cursor: string | undefined,
    limit = PAGE_SIZE,
  ) =>
    apiRequest(
      { url: '/admin/complaints', params: { status, cursor, limit } },
      paginatedResponse(adminComplaintSchema),
    ),
  update: async ({ id, body }: { id: string; body: UpdateComplaintBody }) =>
    (
      await apiRequest(
        { url: `/admin/complaints/${id}`, method: 'PATCH', data: body },
        dataResponse(adminComplaintSchema),
      )
    ).data,
};
