'use client';

import { useMutation } from '@tanstack/react-query';

import { adminUsersApi } from './api';

export function useResetPassword() {
  return useMutation({
    mutationFn: adminUsersApi.resetPassword,
    // The answer is a password: do not keep it once the page has it.
    gcTime: 0,
  });
}
