import {
  contactMessageReceiptSchema,
  dataResponse,
  type CreateContactMessageBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

export const contactApi = {
  /** POST /contact-messages: no login needed. */
  send: async (body: CreateContactMessageBody) =>
    (
      await apiRequest(
        { url: '/contact-messages', method: 'POST', data: body },
        dataResponse(contactMessageReceiptSchema),
      )
    ).data,
};
