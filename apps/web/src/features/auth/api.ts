import {
  dataResponse,
  meResponseSchema,
  type ChangePasswordBody,
  type LoginBody,
  type RegisterBody,
  type ResetPasswordBody,
  type SendOtpBody,
  sendOtpResponseSchema,
  supportContactSchema,
} from '@/contracts';

import { apiClient, apiRequest } from '@/lib/api-client';

import { webSessionResponseSchema } from './schemas';

const post = async (url: string, data: unknown) =>
  (await apiRequest({ url, method: 'POST', data }, webSessionResponseSchema)).data;

export const authApi = {
  login: (body: LoginBody) => post('/auth/login', body),
  register: (body: RegisterBody) => post('/auth/register', body),
  /** Decision 0007: nothing is sent yet; says only whether the phone can be used for this. */
  sendOtp: async (data: SendOtpBody) =>
    (
      await apiRequest(
        { url: '/auth/otp', method: 'POST', data },
        dataResponse(sendOtpResponseSchema),
      )
    ).data,
  resetPassword: (body: ResetPasswordBody) => post('/auth/password/reset', body),
  changePassword: (body: ChangePasswordBody) => post('/me/password', body),
  logout: async () => {
    await apiClient.post('/auth/logout', {});
  },
  /** The number to call when an OTP or reset limit is reached (public). */
  supportContact: async () =>
    (await apiRequest({ url: '/support-contact' }, dataResponse(supportContactSchema))).data,
  me: async () => (await apiRequest({ url: '/me' }, dataResponse(meResponseSchema))).data,
};
