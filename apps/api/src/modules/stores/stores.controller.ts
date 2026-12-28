import type {
  AdminListStoresQuery,
  CreateStoreData,
  StoreSalesQuery,
  UpdateStoreData,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { StoresService } from './stores.service.ts';

export function createStoresController(service: StoresService) {
  const list: RequestHandler = async (req, res) => {
    res.json({ data: await service.list(req.query as unknown as AdminListStoresQuery) });
  };

  const create: RequestHandler = async (req, res) => {
    const data = await service.create(
      requireAuth(req).userId,
      req.body as CreateStoreData,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const update: RequestHandler = async (req, res) => {
    const data = await service.update(
      requireAuth(req).userId,
      Number(req.params.id),
      req.body as UpdateStoreData,
      requestMeta(req),
    );
    res.json({ data });
  };

  const remove: RequestHandler = async (req, res) => {
    await service.remove(requireAuth(req).userId, Number(req.params.id), requestMeta(req));
    res.status(204).end();
  };

  const sales: RequestHandler = async (req, res) => {
    res.json({ data: await service.sales(req.query as unknown as StoreSalesQuery) });
  };

  return { list, create, update, remove, sales };
}

export type StoresController = ReturnType<typeof createStoresController>;
