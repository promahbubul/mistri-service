import {
  STAFF_ROLES,
  adminUpdateWorkerBodySchema,
  adminCreateWorkerBodySchema,
  adminListWorkersQuerySchema,
  applyWorkerBodySchema,
  createPortfolioItemBodySchema,
  earningsQuerySchema,
  idSchema,
  listWorkerReviewsQuerySchema,
  listWorkersQuerySchema,
  updateAvailabilityBodySchema,
  updateWorkerProfileBodySchema,
  workerReasonBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { AdminWorkersController } from './admin-workers.controller.ts';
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
  router.get('/me/dashboard', worker, controller.getDashboard);
  router.get(
    '/me/earnings',
    worker,
    validate({ query: earningsQuerySchema }),
    controller.getEarnings,
  );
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

/**
 * Mounted at /api/v1/workers after workerSelfRoutes (so /me is matched first). No login: the
 * public website and the app search and show approved workers.
 */
export function workerPublicRoutes(controller: WorkersController): Router {
  const router = Router();
  const params = z.object({ id: idSchema });
  router.get('/', validate({ query: listWorkersQuerySchema }), controller.list);
  router.get('/:id', validate({ params }), controller.getProfile);
  router.get(
    '/:id/reviews',
    validate({ params, query: listWorkerReviewsQuerySchema }),
    controller.listReviews,
  );
  return router;
}

/** Mounted at /api/v1/admin/workers (ADMIN). Status rules: worker-status.ts. */
export function adminWorkerRoutes(
  controller: AdminWorkersController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const params = z.object({ id: idSchema });
  router.use(authenticate(), authorize(...STAFF_ROLES));
  router.get('/', validate({ query: adminListWorkersQuerySchema }), controller.list);
  router.post('/', validate({ body: adminCreateWorkerBodySchema }), controller.create);
  router.get('/:id', validate({ params }), controller.get);
  router.patch('/:id', validate({ params, body: adminUpdateWorkerBodySchema }), controller.update);
  router.post(
    '/:id/portfolio',
    validate({ params, body: createPortfolioItemBodySchema }),
    controller.addPortfolioItem,
  );
  router.delete(
    '/:id/portfolio/:itemId',
    validate({ params: params.extend({ itemId: idSchema }) }),
    controller.deletePortfolioItem,
  );
  router.get('/:id/nid', validate({ params }), controller.viewNid);
  router.get('/:id/certificate', validate({ params }), controller.viewCertificate);
  router.post('/:id/approve', validate({ params }), controller.changeStatus('APPROVE'));
  router.post('/:id/reinstate', validate({ params }), controller.changeStatus('REINSTATE'));
  router.post('/:id/unblock', validate({ params }), controller.changeStatus('UNBLOCK'));
  const withReason = validate({ params, body: workerReasonBodySchema });
  router.post('/:id/reject', withReason, controller.changeStatus('REJECT'));
  router.post('/:id/suspend', withReason, controller.changeStatus('SUSPEND'));
  router.post('/:id/block', withReason, controller.changeStatus('BLOCK'));
  return router;
}
