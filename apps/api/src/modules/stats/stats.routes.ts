import { STAFF_ROLES } from '../../contracts/index.ts';
import { Router } from 'express';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';

import type { StatsController } from './stats.controller.ts';

/** Mounted at /api/v1/admin/stats. The web polls it every 60 seconds. */
export function adminStatsRoutes(controller: StatsController, authenticate: Authenticate): Router {
  const router = Router();
  router.get('/', authenticate(), authorize(...STAFF_ROLES), controller.get);
  return router;
}
