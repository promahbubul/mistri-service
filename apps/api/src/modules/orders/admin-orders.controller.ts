import type {
  AdminListOrdersQuery,
  AdminUpdateOrderData,
  OrderAction,
  ReviewOrderPaymentBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { AdminOrdersService, OrderActionInput } from './admin-orders.service.ts';

export function createAdminOrdersController(service: AdminOrdersService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.query as unknown as AdminListOrdersQuery));
  };

  const get: RequestHandler = async (req, res) => {
    res.json({ data: await service.get(String(req.params.id)) });
  };

  /** One handler per action: confirm, ready, dispatch, deliver, cancel. */
  const act =
    (action: OrderAction): RequestHandler =>
    async (req, res) => {
      const data = await service.act(
        requireAuth(req).userId,
        String(req.params.id),
        action,
        req.body as OrderActionInput,
        requestMeta(req),
      );
      res.json({ data });
    };

  const update: RequestHandler = async (req, res) => {
    const data = await service.update(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as AdminUpdateOrderData,
      requestMeta(req),
    );
    res.json({ data });
  };

  const reviewPayment: RequestHandler = async (req, res) => {
    const data = await service.reviewPayment(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as ReviewOrderPaymentBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { list, get, update, act, reviewPayment };
}

export type AdminOrdersController = ReturnType<typeof createAdminOrdersController>;
