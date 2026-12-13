import {
  dataResponse,
  meResponseSchema,
  type ChangePasswordBody,
  type LoginBody,
  type RegisterBody,
} from '@mistri/shared';

import { apiClient, apiRequest } from '@/lib/api-client';

import { webSessionResponseSchema } from './schemas';

const post = async (url: string, data: unknown) =>
  (await apiRequest({ url, method: 'POST', data }, webSessionResponseSchema)).data;

export const authApi = {
  login: (body: LoginBody) => post('/auth/login', body),
  register: (body: RegisterBody) => post('/auth/register', body),
  changePassword: (body: ChangePasswordBody) => post('/me/password', body),
  logout: async () => {
    await apiClient.post('/auth/logout', {});
  },
  me: async () => (await apiRequest({ url: '/me' }, dataResponse(meResponseSchema))).data,
};
