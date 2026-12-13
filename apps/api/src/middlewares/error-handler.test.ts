import { Prisma } from '../db/index.ts';
import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { testLogger as logger } from '../test/helpers.ts';

import { errorHandler } from './error-handler.ts';

/** A throwaway app wired like the real one: pino-http first, errorHandler last. */
function appThrowing(err: unknown) {
  const app = express();
  app.use(pinoHttp({ logger }));
  app.get('/boom', () => {
    throw err;
  });
  app.use(errorHandler);
  return app;
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('Transaction API error', {
    code,
    clientVersion: Prisma.prismaVersion.client,
  });
}

describe('errorHandler', () => {
  it('answers 503 with Retry-After when the database is too busy to start a transaction', async () => {
    const res = await request(appThrowing(prismaError('P2028'))).get('/boom');
    expect(res.status).toBe(503);
    expect(res.headers['retry-after']).toBe('5');
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'সার্ভার এখন ব্যস্ত, কয়েক সেকেন্ড পরে আবার চেষ্টা করুন' },
    });
  });

  it('keeps other database errors as 500 without leaking their message', async () => {
    const res = await request(appThrowing(prismaError('P2010'))).get('/boom');
    expect(res.status).toBe(500);
    expect(res.headers['retry-after']).toBeUndefined();
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('Transaction API');
  });
});
