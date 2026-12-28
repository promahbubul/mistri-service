import type {
  AdminListProductsQuery,
  CreateProductData,
  ListProductsQuery,
  UpdateProductData,
  UpdateShopSettingsBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { ProductsService } from './products.service.ts';

export function createProductsController(service: ProductsService) {
  const listPublic: RequestHandler = async (req, res) => {
    res.json(await service.listPublic(req.query as unknown as ListProductsQuery));
  };

  const getPublic: RequestHandler = async (req, res) => {
    res.json({ data: await service.getPublic(String(req.params.id)) });
  };

  const adminList: RequestHandler = async (req, res) => {
    res.json(
      await service.adminList(
        req.query as unknown as AdminListProductsQuery,
        requireAuth(req).role,
      ),
    );
  };

  const create: RequestHandler = async (req, res) => {
    const { userId, role } = requireAuth(req);
    const data = await service.create(
      userId,
      role,
      req.body as CreateProductData,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const update: RequestHandler = async (req, res) => {
    const { userId, role } = requireAuth(req);
    const data = await service.update(
      userId,
      role,
      String(req.params.id),
      req.body as UpdateProductData,
      requestMeta(req),
    );
    res.json({ data });
  };

  const remove: RequestHandler = async (req, res) => {
    await service.remove(requireAuth(req).userId, String(req.params.id), requestMeta(req));
    res.status(204).end();
  };

  const getSettings: RequestHandler = async (_req, res) => {
    res.json({ data: await service.getSettings() });
  };

  const updateSettings: RequestHandler = async (req, res) => {
    const data = await service.updateSettings(
      requireAuth(req).userId,
      req.body as UpdateShopSettingsBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { listPublic, getPublic, adminList, create, update, remove, getSettings, updateSettings };
}

export type ProductsController = ReturnType<typeof createProductsController>;
