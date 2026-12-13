import { signUploadBodySchema } from '../../contracts/index.ts';
import { Router } from 'express';

import type { Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { UploadsController } from './uploads.controller.ts';

/** Mounted at /api/v1/uploads. */
export function uploadsRoutes(controller: UploadsController, authenticate: Authenticate): Router {
  const router = Router();
  router.post(
    '/sign',
    authenticate(),
    // Each signature lets a client store a file on our Cloudinary quota.
    rateLimitPerIp({ windowMinutes: 15, limit: 60 }),
    validate({ body: signUploadBodySchema }),
    controller.sign,
  );
  return router;
}
