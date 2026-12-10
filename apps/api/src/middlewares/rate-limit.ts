import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';

import { AppError } from '../shared/app-error.ts';

export interface RateLimitOptions {
  windowMinutes: number;
  limit: number;
}

/**
 * Per-IP limit with the in-memory store (no Redis, team decision). One Node process on Hostinger,
 * so the memory store is shared by all requests; it resets when the app restarts.
 */
export function rateLimitPerIp({ windowMinutes, limit }: RateLimitOptions): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'অনেকবার চেষ্টা হয়েছে, একটু পরে আবার চেষ্টা করুন'));
    },
  });
}
