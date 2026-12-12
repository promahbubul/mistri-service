import {
  STATS_CHART_DAYS,
  STATS_CHART_MONTHS,
  adminStatsSchema,
  bookingActionPath,
  dataResponse,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { axisTicks, shortDay, shortMonth } from './chart';

describe('chart helpers', () => {
  it('marks the axis with round numbers that cover the highest bar', () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(axisTicks(23)).toEqual([0, 10, 20, 30]);
    // ৳11,400 in poisha: steps of ৳5,000.
    expect(axisTicks(1_140_000, 100)).toEqual([0, 500_000, 1_000_000, 1_500_000]);
    expect(axisTicks(0, 100)).toEqual([0, 100]);
  });

  it('never leaves a bar above the axis or draws more than five marks', () => {
    for (let max = 0; max <= 1200; max += 1) {
      const ticks = axisTicks(max);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(5);
    }
  });

  it('shortens days and months', () => {
    expect(shortDay('2026-12-05')).toBe('৫ ডিসে');
    expect(shortMonth('2026-09')).toBe('সেপ্টে');
  });
});

describe('admin stats (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const stats = async () =>
    (await apiRequest({ url: '/admin/stats' }, dataResponse(adminStatsSchema), client)).data;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('fills every day and month, and the two booking charts agree', async () => {
    const { charts } = await stats();
    expect(charts.bookingsPerDay).toHaveLength(STATS_CHART_DAYS);
    expect(charts.commissionPerMonth).toHaveLength(STATS_CHART_MONTHS);
    const sum = (rows: { count: number }[]) => rows.reduce((total, row) => total + row.count, 0);
    expect(sum(charts.bookingsBySkill)).toBe(sum(charts.bookingsPerDay));
  });

  it('follows what the admin does', async () => {
    const before = (await stats()).cards;
    expect(before).toMatchObject({
      pendingBookings: 2,
      pendingWorkerApplications: 1,
      openComplaints: 3,
    });
    const { data } = await client.get('/admin/bookings', { params: { status: 'DISPUTED' } });
    await client.post(bookingActionPath('RESOLVE', data.data[0].id), {
      note: 'মিটে গেছে',
      paymentMethod: 'CASH',
    });
    const after = (await stats()).cards;
    expect(after.openComplaints).toBe(before.openComplaints - 1);
    expect(after.commissionDueTotal).toBeGreaterThan(before.commissionDueTotal);
  });

  it('is closed to everyone else', async () => {
    await signIn('01300000102');
    await expect(stats()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
