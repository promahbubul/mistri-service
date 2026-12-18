import {
  adminListSmsLogsQuerySchema,
  sendTestSmsBodySchema,
  updateSmsSettingsBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { SmsController } from './sms.controller.ts';

/** Mounted at /api/v1/admin/sms. ADMIN only. */
export function adminSmsRoutes(controller: SmsController, authenticate: Authenticate): Router {
  const router = Router();
  router.use(authenticate(), authorize('ADMIN'));
  router.get('/settings', controller.getSettings);
  router.put(
    '/settings',
    validate({ body: updateSmsSettingsBodySchema }),
    controller.updateSettings,
  );
  router.get('/summary', controller.summary);
  router.get('/logs', validate({ query: adminListSmsLogsQuerySchema }), controller.listLogs);
  router.post('/test', validate({ body: sendTestSmsBodySchema }), controller.sendTest);
  return router;
}
