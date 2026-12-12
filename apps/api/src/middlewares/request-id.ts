import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';

const HEADER = 'x-request-id';
/** Accept a caller's id only if it is short and harmless (it ends up in logs and headers). */
const SAFE_ID = /^[\w-]{1,64}$/;

/** Gives every request an id (`req.id`), echoed in the `X-Request-Id` response header. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get(HEADER);
  req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(HEADER, String(req.id));
  next();
};
