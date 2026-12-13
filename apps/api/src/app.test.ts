import type { PrismaClient } from './db/index.ts';
import { bdPhoneSchema, paginationQuerySchema } from './contracts/index.ts';
import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApp } from './app.ts';
import { loadEnv } from './config/env.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { rateLimitPerIp } from './middlewares/rate-limit.ts';
import { validate } from './middlewares/validate.ts';
import { testEnv, testLogger as logger } from './test/helpers.ts';

/** Only `$queryRaw` is used so far; the cast keeps the test free of a real database. */
function fakePrisma(queryRaw: () => Promise<unknown>): PrismaClient {
  return { $queryRaw: vi.fn(queryRaw) } as unknown as PrismaClient;
}

function buildApp(queryRaw: () => Promise<unknown> = async () => [{ 1: 1 }]) {
  return createApp({
    env: testEnv,
    logger,
    prisma: fakePrisma(queryRaw),
  });
}

describe('GET /health', () => {
  it('returns 200 without touching the database', async () => {
    const queryRaw = vi.fn(async () => [{ 1: 1 }]);
    const res = await request(buildApp(queryRaw)).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('sets a request id and security headers', async () => {
    const res = await request(buildApp()).get('/health');
    expect(res.headers['x-request-id']).toMatch(/^[\w-]+$/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('keeps a safe incoming request id and replaces an unsafe one', async () => {
    const app = buildApp();
    const kept = await request(app).get('/health').set('X-Request-Id', 'abc-123');
    expect(kept.headers['x-request-id']).toBe('abc-123');
    const replaced = await request(app).get('/health').set('X-Request-Id', 'bad id<script>');
    expect(replaced.headers['x-request-id']).not.toBe('bad id<script>');
  });
});

describe('GET /ready', () => {
  it('returns 200 when the database answers', async () => {
    const res = await request(buildApp()).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });

  it('returns 503 in the error format when the database is down', async () => {
    const res = await request(
      buildApp(async () => {
        throw new Error('connect ECONNREFUSED');
      }),
    ).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: expect.any(String) },
    });
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
  });
});

describe('not found', () => {
  it('returns 404 in the error format', async () => {
    const res = await request(buildApp()).get('/api/v1/nothing-here');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });
});

describe('CORS', () => {
  it('allows a configured origin', async () => {
    const res = await request(buildApp()).get('/health').set('Origin', 'https://mistri.example');
    expect(res.headers['access-control-allow-origin']).toBe('https://mistri.example');
  });

  it('does not allow an unknown origin', async () => {
    const res = await request(buildApp()).get('/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('request body', () => {
  it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
    const res = await request(buildApp())
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 413 for a body over 1mb', async () => {
    const res = await request(buildApp())
      .post('/api/v1/anything')
      .send({ text: 'x'.repeat(1024 * 1024 + 1) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('validate()', () => {
  // A throwaway route wired like the real app: pino-http first, errorHandler last.
  const app = express();
  app.use(pinoHttp({ logger }));
  app.use(express.json());
  app.post(
    '/items/:id',
    validate({
      params: z.object({ id: z.uuid() }),
      query: paginationQuerySchema,
      body: z.object({ phone: bdPhoneSchema }),
    }),
    (req, res) => {
      res.json({ data: { params: req.params, query: req.query, body: req.body } });
    },
  );
  app.use(errorHandler);

  const id = '0190b5a0-0000-7000-8000-000000000000';

  it('replaces raw input with parsed values', async () => {
    const res = await request(app).post(`/items/${id}?limit=5`).send({ phone: '01712-345678' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      params: { id },
      query: { limit: 5 },
      body: { phone: '+8801712345678' },
    });
  });

  it('returns 400 with one detail per problem, prefixed by the request part', async () => {
    const res = await request(app).post('/items/not-a-uuid?limit=500').send({ phone: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(['params.id', 'query.limit', 'body.phone']);
  });
});

describe('rateLimitPerIp()', () => {
  it('returns 429 RATE_LIMITED in the error format once the limit is used up', async () => {
    const app = express();
    app.use(pinoHttp({ logger }));
    app.get('/limited', rateLimitPerIp({ windowMinutes: 1, limit: 2 }), (_req, res) => {
      res.json({ data: 'ok' });
    });
    app.use(errorHandler);

    expect((await request(app).get('/limited')).status).toBe(200);
    expect((await request(app).get('/limited')).status).toBe(200);
    const res = await request(app).get('/limited');
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('loadEnv', () => {
  it('applies defaults and splits CORS_ORIGINS', () => {
    const env = loadEnv({
      DATABASE_URL: 'mysql://u:p@localhost:3306/db',
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      CORS_ORIGINS: 'https://a.example, https://b.example',
    });
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 5000,
      DB_CONNECTION_LIMIT: 5,
      LOG_LEVEL: 'info',
      CORS_ORIGINS: ['https://a.example', 'https://b.example'],
    });
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('throws on an invalid origin', () => {
    expect(() =>
      loadEnv({
        DATABASE_URL: 'mysql://u:p@localhost/db',
        JWT_ACCESS_SECRET: 'x'.repeat(32),
        CORS_ORIGINS: 'not a url',
      }),
    ).toThrow(/CORS_ORIGINS/);
  });
});
