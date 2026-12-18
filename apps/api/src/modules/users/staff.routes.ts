import { createStaffBodySchema, idSchema, updateStaffBodySchema } from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { StaffController } from './staff.controller.ts';

/** Mounted at /api/v1/admin/staff. ADMIN only: managers cannot hand out powers. */
export function adminStaffRoutes(controller: StaffController, authenticate: Authenticate): Router {
  const router = Router();
  router.use(authenticate(), authorize('ADMIN'));
  router.get('/', controller.list);
  router.post('/', validate({ body: createStaffBodySchema }), controller.create);
  router.patch(
    '/:id',
    validate({ params: z.object({ id: idSchema }), body: updateStaffBodySchema }),
    controller.update,
  );
  return router;
}
