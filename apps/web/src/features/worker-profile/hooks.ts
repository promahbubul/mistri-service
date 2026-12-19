'use client';

import type { MyWorkerProfile } from '@/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { adminWorkerQueryKeys } from '@/features/admin-workers/hooks';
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

/** Where the portfolio on screen lives: a worker the staff opened, or the worker's own profile. */
const profileKey = (workerId: string | undefined) =>
  workerId ? adminWorkerQueryKeys.detail(workerId) : myWorkerQueryKey;
type WithPortfolio = Pick<MyWorkerProfile, 'portfolio'>;

/** Uploads the photo or video, then adds it to the portfolio with its caption. */
export function useAddPortfolioItem(workerId?: string) {
  const queryClient = useQueryClient();
  const queryKey = profileKey(workerId);
  return useMutation({
    mutationFn: async ({ file, caption }: { file: File; caption: string }) => {
      const media = await uploadMedia('PORTFOLIO', file);
      return workerProfileApi.addPortfolioItem(
        { mediaKey: media.key, mediaType: media.mediaType, caption },
        workerId,
      );
    },
    onSuccess: (item) => {
      queryClient.setQueryData<WithPortfolio>(queryKey, (profile) =>
        profile ? { ...profile, portfolio: [...profile.portfolio, item] } : profile,
      );
    },
  });
}

/** Removed from the page at once; put back if the server says no. */
export function useDeletePortfolioItem(workerId?: string) {
  const queryClient = useQueryClient();
  const queryKey = profileKey(workerId);
  return useMutation({
    mutationFn: (id: string) => workerProfileApi.deletePortfolioItem(id, workerId),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      const before = queryClient.getQueryData<WithPortfolio>(queryKey);
      if (before) {
        queryClient.setQueryData(queryKey, {
          ...before,
          portfolio: before.portfolio.filter((item) => item.id !== id),
        });
      }
      return before;
    },
    onError: (_error, _id, before) => {
      if (before) queryClient.setQueryData(queryKey, before);
    },
  });
}
