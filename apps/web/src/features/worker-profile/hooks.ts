'use client';

import type { MyWorkerProfile } from '@mistri/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { myWorkerQueryKey } from '@/features/worker-apply/hooks';
import { uploadMedia } from '@/lib/upload';

import { workerProfileApi } from './api';

export function useUpdateWorkerProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: workerProfileApi.update,
    onSuccess: (profile) => queryClient.setQueryData(myWorkerQueryKey, profile),
  });
}

/** Uploads the photo or video, then adds it to the portfolio with its caption. */
export function useAddPortfolioItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, caption }: { file: File; caption: string }) => {
      const media = await uploadMedia('PORTFOLIO', file);
      return workerProfileApi.addPortfolioItem({
        mediaKey: media.key,
        mediaType: media.mediaType,
        caption,
      });
    },
    onSuccess: (item) => {
      queryClient.setQueryData<MyWorkerProfile>(myWorkerQueryKey, (profile) =>
        profile ? { ...profile, portfolio: [...profile.portfolio, item] } : profile,
      );
    },
  });
}

/** Removed from the page at once; put back if the server says no. */
export function useDeletePortfolioItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: workerProfileApi.deletePortfolioItem,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: myWorkerQueryKey, exact: true });
      const before = queryClient.getQueryData<MyWorkerProfile>(myWorkerQueryKey);
      if (before) {
        queryClient.setQueryData(myWorkerQueryKey, {
          ...before,
          portfolio: before.portfolio.filter((item) => item.id !== id),
        });
      }
      return before;
    },
    onError: (_error, _id, before) => {
      if (before) queryClient.setQueryData(myWorkerQueryKey, before);
    },
  });
}
