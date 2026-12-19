import type {
  CreateSettlementData,
  PaymentAccounts,
  ReviewSettlementBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { ListSettlementsQuery, SettlementsService } from './settlements.service.ts';

export function createSettlementsController(service: SettlementsService) {
  const create: RequestHandler = async (req, res) => {
    const data = await service.create(
      requireAuth(req).userId,
      req.body as CreateSettlementData,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const listMine: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await service.listMine(
      requireAuth(req).userId,
      req.query as unknown as ListSettlementsQuery,
    );
    res.json({ data: items, meta: { nextCursor } });
  };

  const adminList: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await service.adminList(
      req.query as unknown as ListSettlementsQuery,
    );
    res.json({ data: items, meta: { nextCursor } });
  };

  const adminGet: RequestHandler = async (req, res) => {
    res.json({ data: await service.adminGet(String(req.params.id)) });
  };

  const review: RequestHandler = async (req, res) => {
    const data = await service.review(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as ReviewSettlementBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  const paymentAccounts: RequestHandler = async (_req, res) => {
    res.json({ data: await service.paymentAccounts() });
  };

  const updatePaymentAccounts: RequestHandler = async (req, res) => {
    const data = await service.updatePaymentAccounts(
      requireAuth(req).userId,
      req.body as PaymentAccounts,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { create, listMine, adminList, adminGet, review, paymentAccounts, updatePaymentAccounts };
}

export type SettlementsController = ReturnType<typeof createSettlementsController>;
