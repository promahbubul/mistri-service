import type { ListNotificationsQuery, RegisterPushTokenBody } from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';

import type { NotificationsService } from './notifications.service.ts';

export function createNotificationsController(service: NotificationsService) {
  const list: RequestHandler = async (req, res) => {
    res.json(
      await service.list(requireAuth(req).userId, req.query as unknown as ListNotificationsQuery),
    );
  };

  const unreadCount: RequestHandler = async (req, res) => {
    res.json({ data: await service.unreadCount(requireAuth(req).userId) });
  };

  const markRead: RequestHandler = async (req, res) => {
    res.json({ data: await service.markRead(requireAuth(req).userId, String(req.params.id)) });
  };

  const markAllRead: RequestHandler = async (req, res) => {
    res.json({ data: await service.markAllRead(requireAuth(req).userId) });
  };

  const registerPushToken: RequestHandler = async (req, res) => {
    await service.registerPushToken(requireAuth(req).userId, req.body as RegisterPushTokenBody);
    res.status(204).end();
  };

  const removePushToken: RequestHandler = async (req, res) => {
    await service.removePushToken(requireAuth(req).userId, String(req.params.token));
    res.status(204).end();
  };

  return { list, unreadCount, markRead, markAllRead, registerPushToken, removePushToken };
}

export type NotificationsController = ReturnType<typeof createNotificationsController>;
