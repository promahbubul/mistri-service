import {
  loginBodySchema,
  logoutBodySchema,
  refreshBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  sendOtpBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';

import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { createAuthController } from './auth.controller.ts';

/** Per IP, on top of the per-account lock after wrong passwords. */
const credentialsLimit = () => rateLimitPerIp({ windowMinutes: 15, limit: 20 });
const refreshLimit = () => rateLimitPerIp({ windowMinutes: 15, limit: 100 });

/** Mounted at /api/v1/auth. */
export function authRoutes(controller: ReturnType<typeof createAuthController>): Router {
  const router = Router();
  const credentials = credentialsLimit();
  router.post(
    '/register',
    credentials,
    validate({ body: registerBodySchema }),
    controller.register,
  );
  router.post('/otp', credentials, validate({ body: sendOtpBodySchema }), controller.sendOtp);
  router.post(
    '/password/reset',
    credentials,
    validate({ body: resetPasswordBodySchema }),
    controller.resetPassword,
  );
  router.post('/login', credentials, validate({ body: loginBodySchema }), controller.login);
  router.post(
    '/refresh',
    refreshLimit(),
    validate({ body: refreshBodySchema }),
    controller.refresh,
  );
  router.post('/logout', validate({ body: logoutBodySchema }), controller.logout);
  return router;
}
