import {
  contactMessageSchema,
  dataResponse,
  paginatedResponse,
  type ContactMessageStatus,
  type ContactTopic,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

export interface AdminContactMessageFilter {
  status: ContactMessageStatus | undefined;
  topic: ContactTopic | undefined;
}

export const adminContactMessagesApi = {
  /** Newest first. */
  list: (filter: AdminContactMessageFilter, cursor: string | undefined, limit: number) =>
    apiRequest(
      { url: '/admin/contact-messages', params: { ...filter, cursor, limit } },
      paginatedResponse(contactMessageSchema),
    ),
  setStatus: async ({ id, status }: { id: string; status: ContactMessageStatus }) =>
    (
      await apiRequest(
        {
          url: `/admin/contact-messages/${encodeURIComponent(id)}`,
          method: 'PATCH',
          data: { status },
        },
        dataResponse(contactMessageSchema),
      )
    ).data,
};
