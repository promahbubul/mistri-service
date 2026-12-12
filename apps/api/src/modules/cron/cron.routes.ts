import { Router } from 'express';

import { cronAuth } from '../../middlewares/cron-auth.ts';

import type { CronController } from './cron.controller.ts';

/**
 * Mounted at /api/v1/internal/cron. hPanel cron POSTs here with `X-Cron-Secret`; no user token,
 * no rate limit, and not in the public OpenAPI document.
 */
export function cronRoutes(controller: CronController, secret: string | undefined): Router {
  const router = Router();
  router.post('/:job', cronAuth(secret), controller.run);
  return router;
}
