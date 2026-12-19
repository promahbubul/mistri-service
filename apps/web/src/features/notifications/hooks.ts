'use client';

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

const queryKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
  unread: ['notifications', 'unread-count'] as const,
};

/** The number on the bell, asked again every 30 seconds while the tab is open. */
export function useUnreadCount() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.unread,
    queryFn: async () => {
      const before = queryClient.getQueryData<number>(queryKeys.unread);
      const count = await notificationsApi.unreadCount();
      // Something came in (or was read on another phone): the open list must show it too.
      if (before !== undefined && before !== count) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.list });
      }
      return count;
    },
    refetchInterval: NOTIFICATIONS_POLL_SECONDS * 1000,
  });
}

/** "নোটিফিকেশন"; "আরও দেখুন" loads the next page. */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: queryKeys.list,
    queryFn: ({ pageParam }) => notificationsApi.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** Shows one (or all, without an id) as read before the server answers. */
async function showAsRead(queryClient: QueryClient, id?: string) {
  // An answer that is on its way still has the old state.
  await queryClient.cancelQueries({ queryKey: queryKeys.all });
  const readAt = new Date().toISOString();
  queryClient.setQueryData<NotificationPages>(
    queryKeys.list,
    (list) => list && withRead(list, readAt, id),
  );
  queryClient.setQueryData<number>(
    queryKeys.unread,
    (count) => count && (id === undefined ? 0 : count - 1),
  );
}

/** Opening one. What it is about has changed, so its page must not show an older copy. */
export function useOpenNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onMutate: (id) => {
      void queryClient.invalidateQueries({ refetchType: 'none' });
      return showAsRead(queryClient, id);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.all }),
  });
}

export function useAnnounce() {
  return useMutation({ mutationFn: notificationsApi.announce });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onMutate: () => showAsRead(queryClient),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.all }),
  });
}
