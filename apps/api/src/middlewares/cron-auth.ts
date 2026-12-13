import { timingSafeEqual } from 'node:crypto';

import { CRON_SECRET_HEADER } from '../contracts/index.ts';
import type { RequestHandler } from 'express';

import { AppError } from '../shared/app-error.ts';

/**
 * Lets a request through only when its `X-Cron-Secret` header equals `secret` (compared in
 * constant time). Without a configured secret every call is refused.
 */
export function cronAuth(secret: string | undefined): RequestHandler {
  const expected = secret ? Buffer.from(secret) : null;
  return (req, _res, next) => {
    const sent = req.get(CRON_SECRET_HEADER);
    const given = sent ? Buffer.from(sent) : null;
    if (
      !expected ||
      !given ||
      given.length !== expected.length ||
      !timingSafeEqual(given, expected)
    ) {
      next(new AppError(401, 'UNAUTHENTICATED', 'অনুমতি নেই'));
      return;
    }
    next();
  };
}
