import type { UploadPurpose } from '@mistri/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';

import { workerQueryKeys } from '@/features/worker-dashboard/hooks';
import { useSession } from '@/lib/session';
import { uploadPhoto } from '@/lib/upload';

import { workerApplyApi } from './api';

/** Sends the application, then reads the user again: the role is WORKER from now on. */
export function useApplyAsWorker() {
  const queryClient = useQueryClient();
  const { refresh } = useSession();
  return useMutation({
    mutationFn: workerApplyApi.apply,
    onSuccess: async (profile) => {
      queryClient.setQueryData(workerQueryKeys.me, profile);
      await refresh();
    },
  });
}

export function useUploadPhoto(purpose: UploadPurpose) {
  return useMutation({ mutationFn: (asset: ImagePickerAsset) => uploadPhoto(purpose, asset) });
}
