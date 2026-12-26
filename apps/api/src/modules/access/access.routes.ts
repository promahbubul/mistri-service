import {
  accessSettingsSchema,
  adminListAccessBlocksQuerySchema,
  contactSettingsSchema,
  createAccessBlockBodySchema,
  idSchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { AccessController } from './access.controller.ts';

/** Mounted at /api/v1. GET /support-contact is public (shown before sign-in). */
export function accessPublicRoutes(controller: AccessController): Router {
  const router = Router();
  router.get('/support-contact', controller.supportContact);
  return router;
}

/** Mounted at /api/v1/admin. ADMIN only. */
export function adminAccessRoutes(
  controller: AccessController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const admin = [authenticate(), authorize('ADMIN')];
  router.get('/settings/access', admin, controller.getSettings);
  router.put(
    '/settings/access',
    admin,
    validate({ body: accessSettingsSchema }),
    controller.updateSettings,
  );
  router.get('/settings/contact', admin, controller.getContactSettings);
  router.put(
    '/settings/contact',
    admin,
    validate({ body: contactSettingsSchema }),
    controller.updateContactSettings,
  );
  router.get(
    '/access-blocks',
    admin,
    validate({ query: adminListAccessBlocksQuerySchema }),
    controller.list,
  );
  router.post(
    '/access-blocks',
    admin,
    validate({ body: createAccessBlockBodySchema }),
    controller.create,
  );
  router.delete(
    '/access-blocks/:id',
    admin,
    validate({ params: z.object({ id: idSchema }) }),
    controller.remove,
  );
  return router;
}
