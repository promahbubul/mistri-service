import type {
  AdminListCommissionsQuery,
  ListCommissionsQuery,
  UpdateCommissionSettingsBody,
  WaiveCommissionBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { CommissionsService } from './commissions.service.ts';

export function createCommissionsController(service: CommissionsService) {
  const listMine: RequestHandler = async (req, res) => {
    res.json(
      await service.listMine(requireAuth(req).userId, req.query as unknown as ListCommissionsQuery),
    );
  };

  const adminList: RequestHandler = async (req, res) => {
    res.json(await service.adminList(req.query as unknown as AdminListCommissionsQuery));
  };

  const waive: RequestHandler = async (req, res) => {
    const { reason } = req.body as WaiveCommissionBody;
    const data = await service.waive(
      requireAuth(req).userId,
      String(req.params.id),
      reason,
      requestMeta(req),
    );
    res.json({ data });
  };

  const getSettings: RequestHandler = async (_req, res) => {
    res.json({ data: await service.getSettings() });
  };

  const updateSettings: RequestHandler = async (req, res) => {
    const data = await service.updateSettings(
      requireAuth(req).userId,
      req.body as UpdateCommissionSettingsBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { listMine, adminList, waive, getSettings, updateSettings };
}

export type CommissionsController = ReturnType<typeof createCommissionsController>;
