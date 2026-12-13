import type { AdminListAuditLogsQuery } from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import type { AuditService } from './audit.service.ts';

export function createAuditController(service: AuditService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.query as unknown as AdminListAuditLogsQuery));
  };
  return { list };
}

export type AuditController = ReturnType<typeof createAuditController>;
