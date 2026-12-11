'use client';

import type { UploadPurpose } from '@mistri/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { meQueryKey } from '@/features/auth/hooks';
import { uploadPhoto } from '@/lib/upload';

import { workerApplyApi } from './api';

export const myWorkerQueryKey = ['workers', 'me'] as const;

export function useMyWorkerProfile(enabled: boolean) {
  return useQuery({ queryKey: myWorkerQueryKey, queryFn: workerApplyApi.me, enabled });
}

/** Sends the application, then renews the session: the role is WORKER from now on. */
export function useApplyAsWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Parameters<typeof workerApplyApi.apply>[0]) => {
      const profile = await workerApplyApi.apply(body);
      queryClient.setQueryData(myWorkerQueryKey, profile);
      const { user } = await workerApplyApi.refreshSession();
      queryClient.setQueryData(meQueryKey, user);
      return profile;
    },
  });
}

export function useUploadPhoto(purpose: UploadPurpose) {
  return useMutation({ mutationFn: (file: File) => uploadPhoto(purpose, file) });
}
