import {
  adminListCommissionsQuerySchema,
  idSchema,
  listCommissionsQuerySchema,
  updateCommissionSettingsBodySchema,
  waiveCommissionBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { CommissionsController } from './commissions.controller.ts';

/** Mounted at /api/v1/commissions (WORKER). */
export function commissionRoutes(
  controller: CommissionsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.get(
    '/',
    authenticate(),
    authorize('WORKER'),
    validate({ query: listCommissionsQuerySchema }),
    controller.listMine,
  );
  return router;
}

/** Mounted at /api/v1/admin (ADMIN): /commissions and /settings/commission. */
export function adminCommissionRoutes(
  controller: CommissionsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const admin = [authenticate(), authorize('ADMIN')];
  router.get(
    '/commissions',
    admin,
    validate({ query: adminListCommissionsQuerySchema }),
    controller.adminList,
  );
  router.post(
    '/commissions/:id/waive',
    admin,
    validate({ params: z.object({ id: idSchema }), body: waiveCommissionBodySchema }),
    controller.waive,
  );
  router.get('/settings/commission', admin, controller.getSettings);
  router.patch(
    '/settings/commission',
    admin,
    validate({ body: updateCommissionSettingsBodySchema }),
    controller.updateSettings,
  );
  return router;
}
