import { pino, type DestinationStream, type Logger } from 'pino';

import type { Env } from '../config/env.ts';

/** Fields that must never reach the logs (AGENTS.md hard rule 3). */
const SENSITIVE_KEYS = [
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'phone',
  'email',
  'nid',
  'nidNumber',
  'token',
  'accessToken',
  'refreshToken',
  'challengeToken',
];

/**
 * Query parameters that may hold a phone number or other personal data (admin search `q`).
 * pino-http logs every request URL and query, so these are masked there too.
 */
const SENSITIVE_QUERY_KEYS = ['q', 'phone'];

const REDACT_PATHS = [
  ...SENSITIVE_QUERY_KEYS.map((key) => `req.query.${key}`),
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-cron-secret"]',
  'res.headers["set-cookie"]',
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
];

/** The URL with the values of SENSITIVE_QUERY_KEYS masked, e.g. `/admin/bookings?q=[REDACTED]`. */
export function redactUrl(url: string): string {
  const start = url.indexOf('?');
  if (start === -1) return url;
  const params = new URLSearchParams(url.slice(start + 1));
  let changed = false;
  for (const key of SENSITIVE_QUERY_KEYS) {
    if (params.has(key)) {
      params.set(key, '[REDACTED]');
      changed = true;
    }
  }
  return changed ? `${url.slice(0, start)}?${params.toString()}` : url;
}

/** `destination` is for tests that read the log lines. */
export function createLogger(
  env: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL'>,
  destination?: DestinationStream,
): Logger {
  const options = {
    level: env.LOG_LEVEL,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    // pino-pretty runs in a worker thread: dev only (Hostinger counts threads as processes).
    transport:
      env.NODE_ENV === 'development' && !destination ? { target: 'pino-pretty' } : undefined,
  };
  return destination ? pino(options, destination) : pino(options);
}
