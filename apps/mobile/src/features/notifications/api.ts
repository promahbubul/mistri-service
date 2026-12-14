import {
  dataResponse,
  markAllReadResultSchema,
  notificationSchema,
  notificationsResponseSchema,
  unreadCountSchema,
  type RegisterPushTokenBody,
} from '@/contracts';

import { apiClient, apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export const notificationsApi = {
  /** The caller's own, newest first. */
  list: (cursor: string | undefined) =>
    apiRequest(
      { url: '/notifications', params: { cursor, limit: PAGE_SIZE } },
      notificationsResponseSchema,
    ),
  unreadCount: async () =>
    (await apiRequest({ url: '/notifications/unread-count' }, dataResponse(unreadCountSchema))).data
      .count,
  markRead: async (id: string) =>
    (
      await apiRequest(
        { url: `/notifications/${id}/read`, method: 'POST' },
        dataResponse(notificationSchema),
      )
    ).data,
  markAllRead: async () =>
    (
      await apiRequest(
        { url: '/notifications/read-all', method: 'POST' },
        dataResponse(markAllReadResultSchema),
      )
    ).data,
  /** This phone gets the caller's push messages from now on. */
  registerPushToken: async (body: RegisterPushTokenBody): Promise<void> => {
    await apiClient.post('/push-tokens', body);
  },
};
