import {
  EARNINGS_MAX_RANGE_DAYS,
  dataResponse,
  daysInRange,
  earningsQuerySchema,
  earningsResponseSchema,
  type EarningsQuery,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { EARNINGS_PERIODS, periodQuery } from './ranges';

describe('periodQuery', () => {
  const now = new Date('2026-12-12T04:00:00.000Z');

  it('leaves this month to the server clock', () => {
    expect(periodQuery('THIS_MONTH', now)).toEqual({});
  });

  it('asks for whole months, the current one included', () => {
    expect(periodQuery('LAST_MONTH', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodQuery('SIX_MONTHS', now)).toEqual({ from: '2026-07-01', to: '2026-12-31' });
    expect(periodQuery('TWELVE_MONTHS', now)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('crosses the year and follows the Dhaka calendar', () => {
    // 31 December 19:00 UTC is already 1 January in Dhaka.
    const newYear = new Date('2026-12-31T19:00:00.000Z');
    expect(periodQuery('LAST_MONTH', newYear)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodQuery('SIX_MONTHS', newYear)).toEqual({ from: '2026-08-01', to: '2027-01-31' });
  });

  it('never asks for more than the api allows, leap years included', () => {
    for (let month = 0; month < 48; month += 1) {
      const at = new Date(Date.UTC(2026, month, 15));
      for (const period of EARNINGS_PERIODS) {
        const query = periodQuery(period, at);
        expect(earningsQuerySchema.safeParse(query).success).toBe(true);
        if (query.from && query.to) {
          expect(daysInRange(query.from, query.to)).toBeLessThanOrEqual(EARNINGS_MAX_RANGE_DAYS);
        }
      }
    }
  });
});

describe('mock earnings API', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const report = async (query: EarningsQuery = {}) =>
    (
      await apiRequest(
        { url: '/workers/me/earnings', params: query },
        dataResponse(earningsResponseSchema),
        client,
      )
    ).data;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000102'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('adds the months up to the summary', async () => {
    const { summary, months, payments } = await report(periodQuery('TWELVE_MONTHS', new Date()));
    expect(months).toHaveLength(12);
    expect(summary.jobs).toBeGreaterThan(0);
    expect(summary.net).toBe(summary.gross - summary.commission);
    expect(months.reduce((total, month) => total + month.net, 0)).toBe(summary.net);
    expect(payments.map((payment) => payment.status)).toEqual(['PENDING', 'REJECTED', 'VERIFIED']);
  });

  it('counts a job in this month once the customer confirms it', async () => {
    const before = (await report()).summary;
    await signIn('01300000101');
    const { data } = await client.get('/bookings', { params: { status: 'COMPLETED' } });
    const booking = data.data[0];
    await client.post(`/bookings/${booking.id}/confirm`, { paymentMethod: 'CASH' });
    await signIn('01300000102');
    const after = (await report()).summary;
    expect(after.jobs).toBe(before.jobs + 1);
    expect(after.gross).toBe(before.gross + booking.finalAmount);
  });

  it('refuses half a range and workers who are not approved', async () => {
    await expect(report({ from: '2026-12-01' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    await signIn('01300000104');
    await expect(report()).rejects.toMatchObject({ code: 'WORKER_NOT_APPROVED' });
  });
});
