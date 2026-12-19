import {
  adminComplaintSchema,
  dataResponse,
  paginatedResponse,
  type ComplaintStatus,
  type UpdateComplaintBody,
} from '@/contracts';

import { dayRange } from '@/features/admin-bookings/actions';
import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export interface AdminComplaintFilter {
  status: ComplaintStatus | undefined;
  /** Raised by or against this account. */
  userId?: string;
  /** Booking number, or the name or phone of either side. */
  q?: string;
  /** Days in Dhaka, both included; empty for no limit. */
  from?: string;
  to?: string;
}

export const adminComplaintsApi = {
  /** Newest first. */
  list: async (
    { from = '', to = '', ...filter }: AdminComplaintFilter,
    cursor: string | undefined,
    limit = PAGE_SIZE,
  ) =>
    apiRequest(
      {
        url: '/admin/complaints',
        params: { ...filter, from: dayRange(from).from, to: dayRange(to).to, cursor, limit },
      },
      paginatedResponse(adminComplaintSchema),
    ),
  get: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/complaints/${encodeURIComponent(id)}` },
        dataResponse(adminComplaintSchema),
      )
    ).data,
  update: async ({ id, body }: { id: string; body: UpdateComplaintBody }) =>
    (
      await apiRequest(
        { url: `/admin/complaints/${id}`, method: 'PATCH', data: body },
        dataResponse(adminComplaintSchema),
      )
    ).data,
};
