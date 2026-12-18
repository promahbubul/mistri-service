'use client';

import type { AuthUser } from '@/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { authApi } from './api';

export const meQueryKey = ['me'] as const;

/** The signed-in user (GET /me). */
export function useMe() {
  return useQuery({ queryKey: meQueryKey, queryFn: authApi.me });
}

/** Keeps the cached user in step after login, register or a password change. */
function useStoreUser() {
  const queryClient = useQueryClient();
  return (user: AuthUser) => queryClient.setQueryData(meQueryKey, user);
}

export function useLogin() {
  const storeUser = useStoreUser();
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: ({ user }) => storeUser(user),
  });
}

export function useRegister() {
  const storeUser = useStoreUser();
  return useMutation({
    mutationFn: authApi.register,
    onSuccess: ({ user }) => storeUser(user),
  });
}

/** Asked only when a limit is reached; the number rarely changes. */
export function useSupportContact() {
  return useQuery({
    queryKey: ['support-contact'],
    queryFn: authApi.supportContact,
    staleTime: 60 * 60_000,
  });
}

export function useSendOtp() {
  return useMutation({ mutationFn: authApi.sendOtp });
}

/** Forgotten password with the OTP; signs in with the new one. */
export function useResetPassword() {
  const storeUser = useStoreUser();
  return useMutation({
    mutationFn: authApi.resetPassword,
    onSuccess: ({ user }) => storeUser(user),
  });
}

export function useChangePassword() {
  const storeUser = useStoreUser();
  return useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: ({ user }) => storeUser(user),
  });
}

/**
 * Signs out, forgets every cached query, and goes to the login page.
 * `busy` stays true until the login page has rendered.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const mutation = useMutation({
    mutationFn: authApi.logout,
    // Only after the BFF cleared the cookies: otherwise proxy.ts would still see a session.
    onSuccess: () => {
      queryClient.clear();
      startNavigation(() => {
        router.replace('/login');
        router.refresh();
      });
    },
  });
  return { ...mutation, busy: mutation.isPending || navigating };
}
