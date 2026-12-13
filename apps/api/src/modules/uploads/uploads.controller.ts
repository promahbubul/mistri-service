import type { SignUploadBody } from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';

import type { UploadsService } from './uploads.service.ts';

export function createUploadsController(service: UploadsService) {
  const sign: RequestHandler = (req, res) => {
    const data = service.sign(requireAuth(req), req.body as SignUploadBody);
    // A signature is a short-lived credential: no cache may keep it.
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data });
  };
  return { sign };
}

export type UploadsController = ReturnType<typeof createUploadsController>;
