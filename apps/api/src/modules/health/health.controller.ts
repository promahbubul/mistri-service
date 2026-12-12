import type { RequestHandler } from 'express';

import { checkDatabase, type HealthDb } from './health.service.ts';

/** Liveness: the process is up. Never touches the database. */
export const getHealth: RequestHandler = (_req, res) => {
  res.json({ data: { status: 'ok' } });
};

/** Readiness: the database answers. 503 otherwise (via the error handler). */
export function getReady(db: HealthDb): RequestHandler {
  return async (_req, res) => {
    await checkDatabase(db);
    res.json({ data: { status: 'ok' } });
  };
}
