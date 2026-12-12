'use client';

import type { AuthUser } from '@mistri/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { meQueryKey } from '@/features/auth/hooks';
import { myWorkerQueryKey } from '@/features/worker-apply/hooks';
import { uploadPhoto } from '@/lib/upload';

import { profileApi } from './api';

/** Shows the saved name or photo everywhere; a worker's own pages show the same two. */
function useProfileSaved() {
  const queryClient = useQueryClient();
  return (user: AuthUser) => {
    queryClient.setQueryData(meQueryKey, user);
    void queryClient.invalidateQueries({ queryKey: myWorkerQueryKey });
  };
}

export function useUpdateName() {
  const saved = useProfileSaved();
  return useMutation({ mutationFn: profileApi.update, onSuccess: saved });
}

/** Uploads the photo, then makes it the caller's picture. */
export function useUpdatePhoto() {
  const saved = useProfileSaved();
  return useMutation({
    mutationFn: async (file: File) => {
      const { key } = await uploadPhoto('AVATAR', file);
      return profileApi.update({ avatarKey: key });
    },
    onSuccess: saved,
  });
}
