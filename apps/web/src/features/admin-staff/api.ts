import {
  createStaffResponseSchema,
  dataResponse,
  staffMemberSchema,
  type CreateStaffBody,
  type UpdateStaffBody,
} from '@/contracts';
import { z } from 'zod';

import { apiRequest } from '@/lib/api-client';

export const adminStaffApi = {
  /** Admins first; the list is short, so it comes whole. */
  list: async () =>
    (await apiRequest({ url: '/admin/staff' }, dataResponse(z.array(staffMemberSchema)))).data,
  /** A customer's number promotes them; a new one answers with a one-time password. */
  create: async (body: CreateStaffBody) =>
    (
      await apiRequest(
        { url: '/admin/staff', method: 'POST', data: body },
        dataResponse(createStaffResponseSchema),
      )
    ).data,
  /** Null once the person is back to a customer. */
  update: async ({ id, body }: { id: string; body: UpdateStaffBody }) =>
    (
      await apiRequest(
        { url: `/admin/staff/${encodeURIComponent(id)}`, method: 'PATCH', data: body },
        dataResponse(staffMemberSchema.nullable()),
      )
    ).data,
};
