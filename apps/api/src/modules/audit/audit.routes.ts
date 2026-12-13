import { adminListAuditLogsQuerySchema } from '../../contracts/index.ts';
import { Router } from 'express';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { AuditController } from './audit.controller.ts';

/** Mounted at /api/v1/admin/audit-logs. Read only: no route edits or deletes a log. */
export function adminAuditRoutes(controller: AuditController, authenticate: Authenticate): Router {
  const router = Router();
  router.get(
    '/',
    authenticate(),
    authorize('ADMIN'),
    validate({ query: adminListAuditLogsQuerySchema }),
    controller.list,
  );
  return router;
}
