import {
  cancelOrderBodySchema,
  createOrderBodySchema,
  idSchema,
  listOrdersQuerySchema,
  resubmitOrderPaymentBodySchema,
} from '@mistri/shared';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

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
