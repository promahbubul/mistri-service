import {
  adminCustomerSchema,
  adminResetPasswordResponseSchema,
  dataResponse,
  paginatedResponse,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export const adminUsersApi = {
  /** Customers, newest first. `q` (name or phone) is already through `searchText`. */
  customers: async (q: string | undefined, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      { url: '/admin/users', params: { q, cursor, limit } },
      paginatedResponse(adminCustomerSchema),
    ),
  /**
   * `userId` is the account's id, not a worker's. Signs the user out everywhere and answers with a
   * temporary password that nobody can read again.
   */
  resetPassword: async (userId: string) =>
    (
      await apiRequest(
        { url: `/admin/users/${encodeURIComponent(userId)}/reset-password`, method: 'POST' },
        dataResponse(adminResetPasswordResponseSchema),
      )
    ).data.temporaryPassword,
};
