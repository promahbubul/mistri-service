import { Writable } from 'node:stream';

import type { PrismaClient } from '../db/index.ts';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../app.ts';
import { testEnv } from '../test/helpers.ts';

import { createLogger, redactUrl } from './logger.ts';

// A made-up number (AGENTS.md hard rule 3).
const PHONE = '01700000123';

describe('logger redaction', () => {
  it('masks sensitive query values in a URL and leaves the rest', () => {
    expect(redactUrl(`/api/v1/admin/bookings?q=${PHONE}&limit=5`)).toBe(
      '/api/v1/admin/bookings?q=%5BREDACTED%5D&limit=5',
    );
    expect(redactUrl('/api/v1/workers?skill=1')).toBe('/api/v1/workers?skill=1');
    expect(redactUrl('/api/v1/me')).toBe('/api/v1/me');
  });

  it('never writes a searched phone number or a token to the request log', async () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'info' }, sink);
    // Unauthenticated: answered before any database call.
    const app = createApp({ env: testEnv, logger, prisma: {} as PrismaClient });

    const res = await request(app)
      .get(`/api/v1/admin/bookings?q=${PHONE}`)
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
    const log = lines.join('');
    expect(log).toContain('/api/v1/admin/bookings');
    expect(log).not.toContain(PHONE);
    expect(log).not.toContain('not-a-real-token');
  });
});
