import {
  contactMessageSchema,
  dataResponse,
  paginatedResponse,
  type ContactMessageStatus,
  type ContactTopic,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export type ContactMessageFilter = { status?: ContactMessageStatus; topic?: ContactTopic };

export const adminContactMessagesApi = {
  /** Newest first. */
  list: async (filter: ContactMessageFilter, cursor: string | undefined) =>
    apiRequest(
      { url: '/admin/contact-messages', params: { ...filter, cursor, limit: PAGE_SIZE } },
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
