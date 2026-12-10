import { pino, type Logger } from 'pino';

import type { Env } from '../config/env.ts';

/** Fields that must never reach the logs (AGENTS.md hard rule 3). */
const SENSITIVE_KEYS = [
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'phone',
  'nid',
  'nidNumber',
  'token',
  'accessToken',
  'refreshToken',
];

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-cron-secret"]',
  'res.headers["set-cookie"]',
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
];

export function createLogger(env: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL'>): Logger {
  return pino({
    level: env.LOG_LEVEL,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    // pino-pretty runs in a worker thread: dev only (Hostinger counts threads as processes).
    transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined,
  });
}
