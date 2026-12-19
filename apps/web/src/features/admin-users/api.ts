import {
  adminCreateCustomerResponseSchema,
  adminCustomerSchema,
  type AdminCreateCustomerBody,
  type AdminResetPasswordBody,
  type AdminUpdateCustomerBody,
  adminResetPasswordResponseSchema,
  dataResponse,
  paginatedResponse,
  type UserStatus,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export interface AdminCustomerFilter {
  /** Name or phone. */
  q: string | undefined;
  status: UserStatus | undefined;
}

export const adminUsersApi = {
  /** Customers, newest first. `q` (name or phone) is already through `searchText`. */
  customers: async (filter: AdminCustomerFilter, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      { url: '/admin/users', params: { ...filter, cursor, limit } },
      paginatedResponse(adminCustomerSchema),
    ),
  customer: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/users/${encodeURIComponent(id)}` },
        dataResponse(adminCustomerSchema),
      )
    ).data,
  /** A customer account with no OTP; the answer holds a temporary password shown once. */
  createCustomer: async (body: AdminCreateCustomerBody) =>
    (
      await apiRequest(
        { url: '/admin/users', method: 'POST', data: body },
        dataResponse(adminCreateCustomerResponseSchema),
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
   * temporary password that nobody can read again; without `newPassword` the api makes one up.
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
