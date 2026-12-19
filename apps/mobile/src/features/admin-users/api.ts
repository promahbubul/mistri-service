import {
  adminCustomerSchema,
  adminResetPasswordResponseSchema,
  dataResponse,
  paginatedResponse,
  type AdminResetPasswordBody,
  type AdminUpdateCustomerBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export const adminUsersApi = {
  /** Customers, newest first. `q` (name or phone) is already through `personSearchText`. */
  customers: async (q: string | undefined, cursor: string | undefined) =>
    apiRequest(
      { url: '/admin/users', params: { q, cursor, limit: PAGE_SIZE } },
      paginatedResponse(adminCustomerSchema),
    ),
  customer: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/users/${encodeURIComponent(id)}` },
        dataResponse(adminCustomerSchema),
      )
    ).data,
  /** Name, photo, block and (ADMIN only) phone; audited by the api. */
  updateCustomer: async ({ id, body }: { id: string; body: AdminUpdateCustomerBody }) =>
    (
      await apiRequest(
        { url: `/admin/users/${encodeURIComponent(id)}`, method: 'PATCH', data: body },
        dataResponse(adminCustomerSchema),
      )
    ).data,
  /**
   * `userId` is the account's id, not a worker's. Signs the user out everywhere and answers with a
   * the password now set (typed, or made up when `newPassword` is left out).
   */
  resetPassword: async ({ userId, newPassword }: { userId: string; newPassword?: string }) =>
    (
      await apiRequest(
        {
          url: `/admin/users/${encodeURIComponent(userId)}/reset-password`,
          method: 'POST',
          data: { newPassword } satisfies AdminResetPasswordBody,
        },
        dataResponse(adminResetPasswordResponseSchema),
      )
    ).data.temporaryPassword,
};
