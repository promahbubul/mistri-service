import { dataResponse, meResponseSchema, type UpdateMeBody } from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const profileApi = {
  /** The name or the photo; the phone number is the login and cannot be changed here. */
  update: async (body: UpdateMeBody) =>
    (await apiRequest({ url: '/me', method: 'PATCH', data: body }, dataResponse(meResponseSchema)))
      .data,
};
