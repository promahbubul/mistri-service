import type {
  CancelOrderBody,
  CreateOrderData,
  ListOrdersQuery,
  ResubmitOrderPaymentData,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';

import type { OrdersService } from './orders.service.ts';

export function createOrdersController(service: OrdersService) {
  const create: RequestHandler = async (req, res) => {
    const data = await service.create(requireAuth(req).userId, req.body as CreateOrderData);
    res.status(201).json({ data });
  };

  const listMine: RequestHandler = async (req, res) => {
    res.json(
      await service.listMine(requireAuth(req).userId, req.query as unknown as ListOrdersQuery),
    );
  };

  const getMine: RequestHandler = async (req, res) => {
    res.json({ data: await service.getMine(requireAuth(req).userId, String(req.params.id)) });
  };

  const cancel: RequestHandler = async (req, res) => {
    const data = await service.cancel(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as CancelOrderBody,
    );
    res.json({ data });
  };

  const resubmitPayment: RequestHandler = async (req, res) => {
    const data = await service.resubmitPayment(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as ResubmitOrderPaymentData,
    );
    res.json({ data });
  };

  return { create, listMine, getMine, cancel, resubmitPayment };
}

export type OrdersController = ReturnType<typeof createOrdersController>;
