import type {
  AdminListComplaintsQuery,
  CreateComplaintBody,
  ListComplaintsQuery,
  UpdateComplaintBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { ComplaintsService } from './complaints.service.ts';

export function createComplaintsController(service: ComplaintsService) {
  const create: RequestHandler = async (req, res) => {
    const data = await service.create(requireAuth(req), req.body as CreateComplaintBody);
    res.status(201).json({ data });
  };

  const listMine: RequestHandler = async (req, res) => {
    res.json(
      await service.listMine(requireAuth(req).userId, req.query as unknown as ListComplaintsQuery),
    );
  };

  const adminList: RequestHandler = async (req, res) => {
    res.json(await service.adminList(req.query as unknown as AdminListComplaintsQuery));
  };

  const adminGet: RequestHandler = async (req, res) => {
    res.json({ data: await service.adminGet(String(req.params.id)) });
  };

  const update: RequestHandler = async (req, res) => {
    const data = await service.update(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as UpdateComplaintBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { create, listMine, adminList, adminGet, update };
}

export type ComplaintsController = ReturnType<typeof createComplaintsController>;
