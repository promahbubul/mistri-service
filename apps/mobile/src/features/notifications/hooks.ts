import { NOTIFICATIONS_POLL_SECONDS } from '@/contracts';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { notificationsApi } from './api';
import { withRead, type NotificationPages } from './notifications';

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
  unread: ['notifications', 'unread-count'] as const,
};

/** The number on the bell, asked again every 30 seconds while the app is in front. */
export function useUnreadCount() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: notificationQueryKeys.unread,
    queryFn: async () => {
      const before = queryClient.getQueryData<number>(notificationQueryKeys.unread);
      const count = await notificationsApi.unreadCount();
      // Something came in (or was read on another phone): the open list must show it too.
      if (before !== undefined && before !== count) {
        void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.list });
      }
      return count;
    },
    refetchInterval: NOTIFICATIONS_POLL_SECONDS * 1000,
  });
}

/** "নোটিফিকেশন"; the next page as the list scrolls. */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notificationQueryKeys.list,
    queryFn: ({ pageParam }) => notificationsApi.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** Shows one (or all, without an id) as read before the server answers. */
async function showAsRead(queryClient: QueryClient, id?: string) {
  // An answer that is on its way still has the old state.
  await queryClient.cancelQueries({ queryKey: notificationQueryKeys.all });
  const readAt = new Date().toISOString();
  queryClient.setQueryData<NotificationPages>(
    notificationQueryKeys.list,
    (list) => list && withRead(list, readAt, id),
  );
  queryClient.setQueryData<number>(
    notificationQueryKeys.unread,
    (count) => count && (id === undefined ? 0 : count - 1),
  );
}

/** Opening one. What it is about has changed, so its screen must not show an older copy. */
export function useOpenNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onMutate: (id) => {
      void queryClient.invalidateQueries({ refetchType: 'none' });
      return showAsRead(queryClient, id);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onMutate: () => showAsRead(queryClient),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all }),
  });
}
