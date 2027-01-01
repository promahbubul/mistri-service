import {
  STAFF_ROLES,
  adminListContactMessagesQuerySchema,
  createContactMessageBodySchema,
  idSchema,
  updateContactMessageBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { ContactMessagesController } from './contact-messages.controller.ts';

/** No login, so a tight per-IP limit keeps the form from being flooded. */
const sendLimit = () => rateLimitPerIp({ windowMinutes: 60, limit: 5 });

/** Mounted at /api/v1/contact-messages: the public contact form. */
export function contactMessageRoutes(controller: ContactMessagesController): Router {
  const router = Router();
  router.post(
    '/',
    sendLimit(),
    validate({ body: createContactMessageBodySchema }),
    controller.create,
  );
  return router;
}

/** Mounted at /api/v1/admin/contact-messages (staff). */
export function adminContactMessageRoutes(
  controller: ContactMessagesController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const staff = [authenticate(), authorize(...STAFF_ROLES)];
  router.get(
    '/',
    ...staff,
    validate({ query: adminListContactMessagesQuerySchema }),
    controller.list,
  );
  router.patch(
    '/:id',
    ...staff,
    validate({ params: z.object({ id: idSchema }), body: updateContactMessageBodySchema }),
    controller.update,
  );
  return router;
}
