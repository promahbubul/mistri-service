import {
  changePasswordBodySchema,
  idSchema,
  updateMeBodySchema,
  updateTwoFactorBodySchema,
} from '@mistri/shared';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { createUsersController } from './users.controller.ts';

type UsersController = ReturnType<typeof createUsersController>;

/** Mounted at /api/v1/me. GET and the password change stay open while mustChangePassword is set. */
export function meRoutes(controller: UsersController, authenticate: Authenticate): Router {
  const router = Router();
  const passwordOnly = authenticate({ allowMustChangePassword: true });
  router.get('/', passwordOnly, controller.getMe);
  router.patch('/', authenticate(), validate({ body: updateMeBodySchema }), controller.updateMe);
  router.post(
    '/password',
    passwordOnly,
    // Guessing the current password with a stolen access token is limited too.
    rateLimitPerIp({ windowMinutes: 15, limit: 10 }),
    validate({ body: changePasswordBodySchema }),
    controller.changePassword,
  );
  router.patch(
    '/two-factor',
    authenticate(),
    // Guessing the password with a stolen access token is limited here too.
    rateLimitPerIp({ windowMinutes: 15, limit: 10 }),
    validate({ body: updateTwoFactorBodySchema }),
    controller.updateTwoFactor,
  );
  return router;
}

/** Mounted at /api/v1/admin/users. */
export function adminUserRoutes(controller: UsersController, authenticate: Authenticate): Router {
  const router = Router();
  router.use(authenticate(), authorize('ADMIN'));
  router.post(
    '/:id/reset-password',
    validate({ params: z.object({ id: idSchema }) }),
    controller.adminResetPassword,
  );
  return router;
}
