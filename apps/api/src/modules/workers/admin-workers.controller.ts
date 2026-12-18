import type {
  AdminListWorkersQuery,
  AdminUpdateWorkerData,
  WorkerReasonBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { AdminWorkerAction, AdminWorkersService } from './admin-workers.service.ts';
import type { WorkersService } from './workers.service.ts';

export function createAdminWorkersController(
  service: AdminWorkersService,
  profiles: Pick<WorkersService, 'adminUpdate'>,
) {
  const list: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await service.list(req.query as unknown as AdminListWorkersQuery);
    res.json({ data: items, meta: { nextCursor } });
  };

  const get: RequestHandler = async (req, res) => {
    res.json({ data: await service.get(String(req.params.id)) });
  };

  /** One handler per action; reject, suspend and block carry a validated reason. */
  const changeStatus =
    (action: AdminWorkerAction): RequestHandler =>
    async (req, res) => {
      const body = req.body as Partial<WorkerReasonBody> | undefined;
      const data = await service.changeStatus(
        requireAuth(req).userId,
        String(req.params.id),
        action,
        body?.reason ?? null,
        requestMeta(req),
      );
      res.json({ data });
    };

  const viewNid: RequestHandler = async (req, res) => {
    const data = await service.viewNid(
      requireAuth(req).userId,
      String(req.params.id),
      requestMeta(req),
    );
    // The NID number and its links must not be kept by any cache.
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data });
  };

  const viewCertificate: RequestHandler = async (req, res) => {
    const data = await service.viewCertificate(
      requireAuth(req).userId,
      String(req.params.id),
      requestMeta(req),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data });
  };

  const update: RequestHandler = async (req, res) => {
    const id = String(req.params.id);
    await profiles.adminUpdate(
      requireAuth(req).userId,
      id,
      req.body as AdminUpdateWorkerData,
      requestMeta(req),
    );
    res.json({ data: await service.get(id) });
  };

  return { list, get, update, changeStatus, viewNid, viewCertificate };
}

export type AdminWorkersController = ReturnType<typeof createAdminWorkersController>;
