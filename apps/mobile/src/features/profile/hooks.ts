import type { AuthUser } from '@/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';

import { workerQueryKeys } from '@/features/worker-dashboard/hooks';
import { useSession } from '@/lib/session';
import { uploadPhoto } from '@/lib/upload';

import { profileApi } from './api';

/** Shows the saved name or photo everywhere; a worker's own screens show the same two. */
function useProfileSaved() {
  const queryClient = useQueryClient();
  const { updateUser } = useSession();
  return (user: AuthUser) => {
    updateUser(user);
    if (user.role === 'WORKER') {
      void queryClient.invalidateQueries({ queryKey: workerQueryKeys.me });
    }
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
    mutationFn: async (asset: ImagePickerAsset) => {
      const { key } = await uploadPhoto('AVATAR', asset);
      return profileApi.update({ avatarKey: key });
    },
    onSuccess: saved,
  });
}
