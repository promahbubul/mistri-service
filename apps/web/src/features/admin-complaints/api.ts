import {
  adminComplaintSchema,
  dataResponse,
  paginatedResponse,
  type ComplaintStatus,
  type UpdateComplaintBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export interface AdminComplaintFilter {
  status: ComplaintStatus | undefined;
  /** Raised by or against this account. */
  userId?: string;
}

export const adminComplaintsApi = {
  /** Newest first. */
  list: async (filter: AdminComplaintFilter, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      { url: '/admin/complaints', params: { ...filter, cursor, limit } },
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
