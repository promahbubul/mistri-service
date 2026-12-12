import type { MyWorkerProfile } from '@mistri/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';

import { workerQueryKeys } from '@/features/worker-dashboard/hooks';
import { uploadMedia } from '@/lib/upload';

import { workerProfileApi } from './api';

export function useUpdateWorkerProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: workerProfileApi.update,
    onSuccess: (profile) => queryClient.setQueryData(workerQueryKeys.me, profile),
  });
}

/** Uploads the photo or video, then adds it to the portfolio with its caption. */
export function useAddPortfolioItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ asset, caption }: { asset: ImagePickerAsset; caption: string }) => {
      const media = await uploadMedia('PORTFOLIO', asset);
      return workerProfileApi.addPortfolioItem({
        mediaKey: media.key,
        mediaType: media.mediaType,
        caption,
      });
    },
    onSuccess: (item) => {
      queryClient.setQueryData<MyWorkerProfile>(workerQueryKeys.me, (profile) =>
        profile ? { ...profile, portfolio: [...profile.portfolio, item] } : profile,
      );
    },
  });
}

/** Removed from the screen at once; put back if the server says no. */
export function useDeletePortfolioItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: workerProfileApi.deletePortfolioItem,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: workerQueryKeys.me, exact: true });
      const before = queryClient.getQueryData<MyWorkerProfile>(workerQueryKeys.me);
      if (before) {
        queryClient.setQueryData(workerQueryKeys.me, {
          ...before,
          portfolio: before.portfolio.filter((item) => item.id !== id),
        });
      }
      return before;
    },
    onError: (_error, _id, before) => {
      if (before) queryClient.setQueryData(workerQueryKeys.me, before);
    },
  });
}
