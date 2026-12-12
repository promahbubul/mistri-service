import type { ChangePasswordBody, LoginBody, RegisterBody } from '@mistri/shared';
import { useMutation } from '@tanstack/react-query';

import { useSession } from '@/lib/session';

import { authApi } from './api';

/** Each of these ends with a new session (tokens saved, user known); the route guards do the rest. */
export function useLogin() {
  const { startSession } = useSession();
  return useMutation({
    mutationFn: async (body: LoginBody) => startSession(await authApi.login(body)),
  });
}

export function useRegister() {
  const { startSession } = useSession();
  return useMutation({
    mutationFn: async (body: RegisterBody) => startSession(await authApi.register(body)),
  });
}

/** Revokes every other session on the server and gives this phone a new token pair. */
export function useChangePassword() {
  const { startSession } = useSession();
  return useMutation({
    mutationFn: async (body: ChangePasswordBody) =>
      startSession(await authApi.changePassword(body)),
  });
}
