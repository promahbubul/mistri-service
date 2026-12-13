import {
  idSchema,
  listNotificationsQuerySchema,
  pushTokenParamsSchema,
  registerPushTokenBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import type { Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { NotificationsController } from './notifications.controller.ts';

/** Mounted at /api/v1. Every role has notifications; each user sees only their own. */
export function notificationRoutes(
  controller: NotificationsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.get(
    '/notifications',
    authenticate(),
    validate({ query: listNotificationsQuerySchema }),
    controller.list,
  );
  router.get('/notifications/unread-count', authenticate(), controller.unreadCount);
  router.post('/notifications/read-all', authenticate(), controller.markAllRead);
  router.post(
    '/notifications/:id/read',
    authenticate(),
    validate({ params: z.object({ id: idSchema }) }),
    controller.markRead,
  );
  router.post(
    '/push-tokens',
    authenticate(),
    validate({ body: registerPushTokenBodySchema }),
    controller.registerPushToken,
  );
  // Logout calls this, so a user who still must change their password can use it too.
  router.delete(
    '/push-tokens/:token',
    authenticate({ allowMustChangePassword: true }),
    validate({ params: pushTokenParamsSchema }),
    controller.removePushToken,
  );
  return router;
}
