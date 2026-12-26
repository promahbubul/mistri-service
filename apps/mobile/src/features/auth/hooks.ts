import type { ChangePasswordBody, LoginBody, RegisterBody, ResetPasswordBody } from '@/contracts';
import { useMutation } from '@tanstack/react-query';

import { useSession } from '@/lib/session';

import { authApi } from './api';
import { markJustRegistered } from './just-registered';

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
    mutationFn: async (body: RegisterBody) => {
      const session = await authApi.register(body);
      markJustRegistered();
      return startSession(session);
    },
  });
}

export function useSendOtp() {
  return useMutation({ mutationFn: authApi.sendOtp });
}

/** Forgotten password with the OTP: a new password and a new session. */
export function useResetPassword() {
  const { startSession } = useSession();
  return useMutation({
    mutationFn: async (body: ResetPasswordBody) => startSession(await authApi.resetPassword(body)),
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
