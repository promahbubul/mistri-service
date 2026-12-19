import {
  STAFF_ROLES,
  ORDER_ACTIONS,
  ORDER_ACTION_ROUTES,
  adminListOrdersQuerySchema,
  adminUpdateOrderBodySchema,
  orderNoteBodySchema,
  reviewOrderPaymentBodySchema,
  cancelOrderBodySchema,
  createOrderBodySchema,
  idSchema,
  listOrdersQuerySchema,
  resubmitOrderPaymentBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { AdminOrdersController } from './admin-orders.controller.ts';
import type { OrdersController } from './orders.controller.ts';

const idParams = z.object({ id: idSchema });

/** Mounted at /api/v1/orders: customers and workers buy; admins have their own routes. */
export function orderRoutes(controller: OrdersController, authenticate: Authenticate): Router {
  const router = Router();
  const buyer = [authenticate(), authorize('CUSTOMER', 'WORKER')];
  router.post('/', ...buyer, validate({ body: createOrderBodySchema }), controller.create);
  router.get('/', ...buyer, validate({ query: listOrdersQuerySchema }), controller.listMine);
  router.get('/:id', ...buyer, validate({ params: idParams }), controller.getMine);
  router.post(
    '/:id/cancel',
    ...buyer,
    validate({ params: idParams, body: cancelOrderBodySchema }),
    controller.cancel,
  );
  router.post(
    '/:id/payment',
    ...buyer,
    validate({ params: idParams, body: resubmitOrderPaymentBodySchema }),
    controller.resubmitPayment,
  );
  return router;
}

/** Mounted at /api/v1/admin/orders. */
export function adminOrderRoutes(
  controller: AdminOrdersController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.use(authenticate(), authorize(...STAFF_ROLES));
  router.get('/', validate({ query: adminListOrdersQuerySchema }), controller.list);
  router.get('/:id', validate({ params: idParams }), controller.get);
  router.patch(
    '/:id',
    validate({ params: idParams, body: adminUpdateOrderBodySchema }),
    controller.update,
  );
  // One route per action (ORDER_ACTION_ROUTES); who may take which is in shop.ts (409 otherwise).
  for (const action of ORDER_ACTIONS) {
    router.post(
      `/:id/${ORDER_ACTION_ROUTES[action]}`,
      validate({
        params: idParams,
        body: action === 'CANCEL' ? cancelOrderBodySchema : orderNoteBodySchema,
      }),
      controller.act(action),
    );
  }
  router.post(
    '/:id/payment',
    validate({ params: idParams, body: reviewOrderPaymentBodySchema }),
    controller.reviewPayment,
  );
  return router;
}
