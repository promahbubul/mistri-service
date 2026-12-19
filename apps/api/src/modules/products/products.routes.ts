import {
  STAFF_ROLES,
  adminListProductsQuerySchema,
  createProductBodySchema,
  idSchema,
  listProductsQuerySchema,
  updateProductBodySchema,
  updateShopSettingsBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { ProductsController } from './products.controller.ts';

const idParams = z.object({ id: idSchema });

/** Mounted at /api/v1: the shop window, no login. */
export function productRoutes(controller: ProductsController): Router {
  const router = Router();
  router.get('/products', validate({ query: listProductsQuerySchema }), controller.listPublic);
  router.get('/products/:id', validate({ params: idParams }), controller.getPublic);
  router.get('/shop/settings', controller.getSettings);
  return router;
}

/** Mounted at /api/v1/admin. */
export function adminProductRoutes(
  controller: ProductsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.get(
    '/products',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ query: adminListProductsQuerySchema }),
    controller.adminList,
  );
  router.post(
    '/products',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ body: createProductBodySchema }),
    controller.create,
  );
  router.patch(
    '/products/:id',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ params: idParams, body: updateProductBodySchema }),
    controller.update,
  );
  router.delete(
    '/products/:id',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ params: idParams }),
    controller.remove,
  );
  router.patch(
    '/shop/settings',
    authenticate(),
    authorize(...STAFF_ROLES),
    validate({ body: updateShopSettingsBodySchema }),
    controller.updateSettings,
  );
  return router;
}
