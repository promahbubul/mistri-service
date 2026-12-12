import {
  forgotPasswordBodySchema,
  login2faBodySchema,
  loginBodySchema,
  logoutBodySchema,
  refreshBodySchema,
  registerBodySchema,
  resendOtpBodySchema,
  resetPasswordBodySchema,
  twoFactorChallengeBodySchema,
  verifyEmailBodySchema,
} from '@mistri/shared';
import { Router } from 'express';

import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { createAuthController } from './auth.controller.ts';

/** Per IP, on top of the per-account lock after wrong passwords. */
const credentialsLimit = () => rateLimitPerIp({ windowMinutes: 15, limit: 20 });
const refreshLimit = () => rateLimitPerIp({ windowMinutes: 15, limit: 100 });
/**
 * Per IP, on top of the per-code limits (wrong tries, cooldown, daily cap per user): guessing
 * codes or sending emails to many addresses from one place.
 */
const codeLimit = () => rateLimitPerIp({ windowMinutes: 15, limit: 30 });
const emailLimit = () => rateLimitPerIp({ windowMinutes: 15, limit: 10 });

/** Mounted at /api/v1/auth. */
export function authRoutes(controller: ReturnType<typeof createAuthController>): Router {
  const router = Router();
  const credentials = credentialsLimit();
  const codes = codeLimit();
  const emails = emailLimit();

  router.post(
    '/register',
    credentials,
    emails,
    validate({ body: registerBodySchema }),
    controller.register,
  );
  router.post(
    '/verify-email',
    codes,
    validate({ body: verifyEmailBodySchema }),
    controller.verifyEmail,
  );
  router.post('/resend-otp', emails, validate({ body: resendOtpBodySchema }), controller.resendOtp);

  router.post('/login', credentials, validate({ body: loginBodySchema }), controller.login);
  router.post(
    '/login/2fa',
    codes,
    validate({ body: login2faBodySchema }),
    controller.loginTwoFactor,
  );
  router.post(
    '/login/2fa/resend',
    emails,
    validate({ body: twoFactorChallengeBodySchema }),
    controller.resendTwoFactor,
  );

  router.post(
    '/forgot-password',
    emails,
    validate({ body: forgotPasswordBodySchema }),
    controller.forgotPassword,
  );
  router.post(
    '/reset-password',
    codes,
    validate({ body: resetPasswordBodySchema }),
    controller.resetPassword,
  );

  router.post(
    '/refresh',
    refreshLimit(),
    validate({ body: refreshBodySchema }),
    controller.refresh,
  );
  router.post('/logout', validate({ body: logoutBodySchema }), controller.logout);
  return router;
}
