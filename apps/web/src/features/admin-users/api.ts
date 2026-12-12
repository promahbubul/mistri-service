import { adminResetPasswordResponseSchema, dataResponse } from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const adminUsersApi = {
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
