import {
  STAFF_ROLES,
  catalogIdSchema,
  createAreaBodySchema,
  createSkillBodySchema,
  updateAreaBodySchema,
  updateSkillBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { CatalogController } from './catalog.controller.ts';

const idParams = z.object({ id: catalogIdSchema });

/** Mounted at /api/v1: GET /skills and GET /areas, no sign-in needed. */
export function catalogRoutes(controller: CatalogController): Router {
  const router = Router();
  router.get('/skills', controller.listSkills);
  router.get('/areas', controller.listAreas);
  return router;
}

/** Mounted at /api/v1/admin: /skills and /areas, ADMIN only. */
export function adminCatalogRoutes(
  controller: CatalogController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const admin = [authenticate(), authorize(...STAFF_ROLES)];
  router.get('/skills', admin, controller.adminListSkills);
  router.post('/skills', admin, validate({ body: createSkillBodySchema }), controller.createSkill);
  router.patch(
    '/skills/:id',
    admin,
    validate({ params: idParams, body: updateSkillBodySchema }),
    controller.updateSkill,
  );
  router.delete('/skills/:id', admin, validate({ params: idParams }), controller.deleteSkill);
  router.get('/areas', admin, controller.adminListAreas);
  router.post('/areas', admin, validate({ body: createAreaBodySchema }), controller.createArea);
  router.patch(
    '/areas/:id',
    admin,
    validate({ params: idParams, body: updateAreaBodySchema }),
    controller.updateArea,
  );
  router.delete('/areas/:id', admin, validate({ params: idParams }), controller.deleteArea);
  return router;
}
