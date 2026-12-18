import type {
  AccessSettings,
  AdminListAccessBlocksQuery,
  CreateAccessBlockBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { AccessService } from './access.service.ts';

export function createAccessController(service: AccessService) {
  const supportContact: RequestHandler = async (_req, res) => {
    res.json({ data: await service.supportContact() });
  };

  const getSettings: RequestHandler = async (_req, res) => {
    res.json({ data: await service.getSettings() });
  };

  const updateSettings: RequestHandler = async (req, res) => {
    const data = await service.updateSettings(
      requireAuth(req).userId,
      req.body as AccessSettings,
      requestMeta(req),
    );
    res.json({ data });
  };

  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.query as unknown as AdminListAccessBlocksQuery));
  };

  const create: RequestHandler = async (req, res) => {
    const data = await service.create(
      requireAuth(req).userId,
      req.body as CreateAccessBlockBody,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const remove: RequestHandler = async (req, res) => {
    await service.remove(requireAuth(req).userId, String(req.params.id), requestMeta(req));
    res.status(204).end();
  };

  return { supportContact, getSettings, updateSettings, list, create, remove };
}

export type AccessController = ReturnType<typeof createAccessController>;
