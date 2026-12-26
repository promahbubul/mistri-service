import {
  authTokensResponseSchema,
  dataResponse,
  meResponseSchema,
  type ChangePasswordBody,
  type DeleteMeBody,
  type LoginBody,
  type RegisterBody,
  type ResetPasswordBody,
  type SendOtpBody,
  sendOtpResponseSchema,
} from '@/contracts';

import { apiClient, apiRequest } from '@/lib/api-client';

const sessionResponseSchema = dataResponse(authTokensResponseSchema);

/** Login, register and a password change all answer with a new token pair and the user. */
const startSession = async (url: string, data: unknown) =>
  (await apiRequest({ url, method: 'POST', data }, sessionResponseSchema)).data;

export const authApi = {
  login: (body: LoginBody) => startSession('/auth/login', body),
  register: (body: RegisterBody) => startSession('/auth/register', body),
  /** Decision 0007: nothing is sent yet; says only whether the phone can be used for this. */
  sendOtp: async (data: SendOtpBody) =>
    (
      await apiRequest(
        { url: '/auth/otp', method: 'POST', data },
        dataResponse(sendOtpResponseSchema),
      )
    ).data,
  resetPassword: (body: ResetPasswordBody) => startSession('/auth/password/reset', body),
  changePassword: (body: ChangePasswordBody) => startSession('/me/password', body),
  me: async () => (await apiRequest({ url: '/me' }, dataResponse(meResponseSchema))).data,
  /** Deletes the signed-in account (asks the password again); every session ends. */
  deleteAccount: async (data: DeleteMeBody) => {
    await apiClient.delete('/me', { data });
  },
  /** Revokes the refresh token on the server. */
  logout: async (refreshToken: string) => {
    await apiClient.post('/auth/logout', { refreshToken });
  },
};
