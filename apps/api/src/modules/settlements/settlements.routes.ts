import {
  createSettlementBodySchema,
  idSchema,
  paymentAccountsSchema,
  reviewSettlementBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { SettlementsController } from './settlements.controller.ts';
import { listSettlementsQuerySchema } from './settlements.service.ts';

/** Mounted at /api/v1: the worker's settlements and the platform accounts. */
export function settlementRoutes(
  controller: SettlementsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const worker = [authenticate(), authorize('WORKER')];
  router.post(
    '/commissions/settlements',
    worker,
    // Each try checks a TrxID and maybe a file on Cloudinary.
    rateLimitPerIp({ windowMinutes: 60, limit: 20 }),
    validate({ body: createSettlementBodySchema }),
    controller.create,
  );
  router.get(
    '/commissions/settlements',
    worker,
    validate({ query: listSettlementsQuerySchema }),
    controller.listMine,
  );
  router.get('/payment-accounts', authenticate(), controller.paymentAccounts);
  return router;
}

/** Mounted at /api/v1/admin (ADMIN). */
export function adminSettlementRoutes(
  controller: SettlementsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  const admin = [authenticate(), authorize('ADMIN')];
  router.get(
    '/settlements',
    admin,
    validate({ query: listSettlementsQuerySchema }),
    controller.adminList,
  );
  router.get(
    '/settlements/:id',
    admin,
    validate({ params: z.object({ id: idSchema }) }),
    controller.adminGet,
  );
  router.post(
    '/settlements/:id/review',
    admin,
    validate({ params: z.object({ id: idSchema }), body: reviewSettlementBodySchema }),
    controller.review,
  );
  router.put(
    '/settings/payment-accounts',
    admin,
    validate({ body: paymentAccountsSchema }),
    controller.updatePaymentAccounts,
  );
  return router;
}
