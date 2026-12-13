import { Prisma } from '../db/index.ts';
import type { ErrorResponse } from '../contracts/index.ts';
import type { ErrorRequestHandler, Response } from 'express';

import { AppError } from '../shared/app-error.ts';

function send(res: Response, status: number, error: ErrorResponse['error']): void {
  res.status(status).json({ error } satisfies ErrorResponse);
}

/** Errors thrown by express.json() (malformed or oversized body) carry `type` and `status`. */
function isBodyParserError(err: unknown): err is { type: string; status: number } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    typeof err.type === 'string' &&
    err.type.startsWith('entity.') &&
    'status' in err &&
    typeof err.status === 'number'
  );
}

/** Seconds a client should wait before retrying when the database is busy. */
const BUSY_RETRY_AFTER_SECONDS = 5;

/**
 * P2028: a transaction could not start in time (every pooled connection busy) or ran past its
 * timeout. It is load, not a bug: the client gets 503 and can simply retry.
 */
function isDatabaseBusy(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2028';
}

/**
 * The single place that writes error responses (AGENTS.md: never res.status(500) by hand).
 * Unknown errors become 500 INTERNAL_ERROR; their details go to the log, never to the client.
 */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    if (err.status >= 500) req.log.error({ err }, err.message);
    send(res, err.status, {
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (isBodyParserError(err)) {
    if (err.type === 'entity.too.large') {
      send(res, 413, { code: 'VALIDATION_ERROR', message: 'পাঠানো তথ্য অনেক বড়' });
    } else {
      send(res, 400, { code: 'VALIDATION_ERROR', message: 'পাঠানো তথ্য পড়া যায়নি' });
    }
    return;
  }

  if (isDatabaseBusy(err)) {
    req.log.warn({ err }, 'Database busy');
    res.setHeader('Retry-After', String(BUSY_RETRY_AFTER_SECONDS));
    send(res, 503, {
      code: 'INTERNAL_ERROR',
      message: 'সার্ভার এখন ব্যস্ত, কয়েক সেকেন্ড পরে আবার চেষ্টা করুন',
    });
    return;
  }

  req.log.error({ err }, 'Unhandled error');
  send(res, 500, {
    code: 'INTERNAL_ERROR',
    message: 'সার্ভারে সমস্যা হয়েছে, একটু পরে আবার চেষ্টা করুন',
  });
};
