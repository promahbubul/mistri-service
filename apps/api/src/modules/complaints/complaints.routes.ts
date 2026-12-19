import {
  STAFF_ROLES,
  adminListComplaintsQuerySchema,
  createComplaintBodySchema,
  idSchema,
  listComplaintsQuerySchema,
  updateComplaintBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { ComplaintsController } from './complaints.controller.ts';

/** Mounted at /api/v1/complaints: customers and workers file and see their own. */
export function complaintRoutes(
  controller: ComplaintsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.post(
    '/',
    authenticate(),
    authorize('CUSTOMER', 'WORKER'),
    validate({ body: createComplaintBodySchema }),
    controller.create,
  );
  router.get(
    '/',
    authenticate(),
    authorize('CUSTOMER', 'WORKER'),
    validate({ query: listComplaintsQuerySchema }),
    controller.listMine,
  );
  return router;
}

/** Mounted at /api/v1/admin/complaints. */
export function adminComplaintRoutes(
  controller: ComplaintsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.get(
    '/',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ query: adminListComplaintsQuerySchema }),
    controller.adminList,
  );
  router.get(
    '/:id',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ params: z.object({ id: idSchema }) }),
    controller.adminGet,
  );
  router.patch(
    '/:id',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ params: z.object({ id: idSchema }), body: updateComplaintBodySchema }),
    controller.update,
  );
  return router;
}
