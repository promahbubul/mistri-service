import {
  STAFF_ROLES,
  adminListStoresQuerySchema,
  catalogIdSchema,
  createStoreBodySchema,
  storeSalesQuerySchema,
  updateStoreBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { StoresController } from './stores.controller.ts';

const idParams = z.object({ id: catalogIdSchema });

/** Mounted at /api/v1/admin: stores the shop's products come from (staff). */
export function adminStoreRoutes(controller: StoresController, authenticate: Authenticate): Router {
  const router = Router();
  const staff = [authenticate(), authorize(...STAFF_ROLES)];
  router.get('/stores', ...staff, validate({ query: adminListStoresQuerySchema }), controller.list);
  // Before /stores/:id. Cost and profit: ADMIN only.
  router.get(
    '/stores/sales',
    authenticate(),
    authorize('ADMIN'),
    validate({ query: storeSalesQuerySchema }),
    controller.sales,
  );
  router.post('/stores', ...staff, validate({ body: createStoreBodySchema }), controller.create);
  router.patch(
    '/stores/:id',
    ...staff,
    validate({ params: idParams, body: updateStoreBodySchema }),
    controller.update,
  );
  router.delete('/stores/:id', ...staff, validate({ params: idParams }), controller.remove);
  return router;
}
