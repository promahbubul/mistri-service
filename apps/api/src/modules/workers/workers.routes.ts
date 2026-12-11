import {
  applyWorkerBodySchema,
  createPortfolioItemBodySchema,
  idSchema,
  updateAvailabilityBodySchema,
  updateWorkerProfileBodySchema,
} from '@mistri/shared';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { WorkersController } from './workers.controller.ts';

/** Mounted at /api/v1/workers: the signed-in worker's own routes. */
export function workerSelfRoutes(
  controller: WorkersController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.post(
    '/apply',
    authenticate(),
    authorize('CUSTOMER', 'WORKER'),
    // Each try checks files on Cloudinary and an NID hash.
    rateLimitPerIp({ windowMinutes: 60, limit: 10 }),
    validate({ body: applyWorkerBodySchema }),
    controller.apply,
  );

  const worker = [authenticate(), authorize('WORKER')];
  router.get('/me', worker, controller.getMe);
  router.patch(
    '/me',
    worker,
    validate({ body: updateWorkerProfileBodySchema }),
    controller.updateMe,
  );
  router.patch(
    '/me/availability',
    worker,
    validate({ body: updateAvailabilityBodySchema }),
    controller.setAvailability,
  );
  router.post(
    '/me/portfolio',
    worker,
    validate({ body: createPortfolioItemBodySchema }),
    controller.addPortfolioItem,
  );
  router.delete(
    '/me/portfolio/:id',
    worker,
    validate({ params: z.object({ id: idSchema }) }),
    controller.deletePortfolioItem,
  );
  return router;
}
