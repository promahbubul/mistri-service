import {
  complaintSchema,
  dataResponse,
  paginatedResponse,
  type ComplaintStatus,
  type CreateComplaintBody,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 10;

export const complaintsApi = {
  /** The ones the caller made, newest first. A disputed booking is one too. */
  list: (status: ComplaintStatus | undefined, cursor: string | undefined) =>
    apiRequest(
      { url: '/complaints', params: { status, cursor, limit: PAGE_SIZE } },
      paginatedResponse(complaintSchema),
    ),
  create: async (body: CreateComplaintBody) =>
    (
      await apiRequest(
        { url: '/complaints', method: 'POST', data: body },
        dataResponse(complaintSchema),
      )
    ).data,
};
