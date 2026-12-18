import type { CreateStaffBody, UpdateStaffBody } from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { StaffService } from './staff.service.ts';

export function createStaffController(service: StaffService) {
  const list: RequestHandler = async (_req, res) => {
    res.json({ data: await service.list() });
  };

  const create: RequestHandler = async (req, res) => {
    const data = await service.create(
      requireAuth(req).userId,
      req.body as CreateStaffBody,
      requestMeta(req),
    );
    // The temporary password must not be kept by any cache.
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ data });
  };

  const update: RequestHandler = async (req, res) => {
    const data = await service.update(
      requireAuth(req).userId,
      String(req.params.id),
      req.body as UpdateStaffBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { list, create, update };
}

export type StaffController = ReturnType<typeof createStaffController>;
