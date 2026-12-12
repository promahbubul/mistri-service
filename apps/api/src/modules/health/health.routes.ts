import { Router } from 'express';

import { getHealth, getReady } from './health.controller.ts';
import type { HealthDb } from './health.service.ts';

/** Mounted at the root (not /api/v1): Hostinger and the uptime monitor call these. */
export function healthRoutes(db: HealthDb): Router {
  const router = Router();
  router.get('/health', getHealth);
  router.get('/ready', getReady(db));
  return router;
}
