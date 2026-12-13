import { reportParamsSchema, reportQuerySchema } from '../../contracts/index.ts';
import { Router } from 'express';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { ReportsController } from './reports.controller.ts';

/** Mounted at /api/v1/admin/reports. A download is a read: no audit log row. */
export function adminReportRoutes(
  controller: ReportsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.get(
    '/:type',
    authenticate(),
    authorize('ADMIN'),
    validate({ params: reportParamsSchema, query: reportQuerySchema }),
    controller.download,
  );
  return router;
}
