import {
  DEFAULT_COMMISSION_SETTINGS,
  adminCommissionsResponseSchema,
  commissionSettingsSchema,
  commissionsResponseSchema,
  dataResponse,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { changedSettings, commissionSettingsFormSchema, toFormValues } from './schemas';

const valid = toFormValues(DEFAULT_COMMISSION_SETTINGS);

describe('commissionSettingsFormSchema', () => {
  const errorFields = (changes: Partial<typeof valid>) =>
    (commissionSettingsFormSchema.safeParse({ ...valid, ...changes }).error?.issues ?? []).map(
      (issue) => issue.path[0],
    );

  it('turns percent, taka and days into the api units and back', () => {
    expect(valid).toEqual({ defaultRateBps: '10', dueLimitPoisha: '5000', dueMaxDays: '30' });
    expect(commissionSettingsFormSchema.parse(valid)).toEqual(DEFAULT_COMMISSION_SETTINGS);
    const odd = { defaultRateBps: 1_205, dueLimitPoisha: 500_050, dueMaxDays: 7 };
    expect(commissionSettingsFormSchema.parse(toFormValues(odd))).toEqual(odd);
  });

  it('reads Bangla digits, commas and decimals without rounding errors', () => {
    expect(
      commissionSettingsFormSchema.parse({
        defaultRateBps: ' ১২.৫ ',
        dueLimitPoisha: '১০,০০,০০০',
        dueMaxDays: '৪৫',
      }),
    ).toEqual({ defaultRateBps: 1_250, dueLimitPoisha: 100_000_000, dueMaxDays: 45 });
    // 1.15 * 100 is 114.99999999999999 in floating point.
    expect(
      commissionSettingsFormSchema.parse({ ...valid, defaultRateBps: '1.15' }).defaultRateBps,
    ).toBe(115);
  });

  it('keeps the api limits and refuses what is not a number', () => {
    expect(errorFields({ defaultRateBps: '50' })).toEqual([]);
    expect(errorFields({ defaultRateBps: '50.01' })).toEqual(['defaultRateBps']);
    expect(errorFields({ defaultRateBps: '-5' })).toEqual(['defaultRateBps']);
    expect(errorFields({ dueLimitPoisha: '1000000.01' })).toEqual(['dueLimitPoisha']);
    expect(errorFields({ dueLimitPoisha: 'অনেক' })).toEqual(['dueLimitPoisha']);
    expect(errorFields({ dueMaxDays: '0' })).toEqual(['dueMaxDays']);
    expect(errorFields({ dueMaxDays: '366' })).toEqual(['dueMaxDays']);
    expect(errorFields({ dueMaxDays: '2.5' })).toEqual(['dueMaxDays']);
    expect(errorFields({ dueMaxDays: ' ' })).toContain('dueMaxDays');
  });

  it('sends only what changed', () => {
    const saved = DEFAULT_COMMISSION_SETTINGS;
    expect(changedSettings(saved, { ...saved })).toBeNull();
    expect(changedSettings(saved, { ...saved, dueMaxDays: 45 })).toEqual({ dueMaxDays: 45 });
  });
});

describe('commission settings (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const settings = (method: 'GET' | 'PATCH' = 'GET', data?: unknown) =>
    apiRequest(
      { url: '/admin/settings/commission', method, data },
      dataResponse(commissionSettingsSchema),
      client,
    );
  const mine = () => apiRequest({ url: '/commissions' }, commissionsResponseSchema, client);

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('saves the sent field, keeps the others and refuses an empty change', async () => {
    const { data } = await settings('PATCH', { dueMaxDays: 45 });
    expect(data).toEqual({ ...DEFAULT_COMMISSION_SETTINGS, dueMaxDays: 45 });
    expect((await settings()).data).toEqual(data);
    await expect(settings('PATCH', {})).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('moves workers in and out of "overdue" with the limit', async () => {
    await settings('PATCH', { dueLimitPoisha: 100 });
    const { data } = await apiRequest(
      { url: '/admin/commissions', params: { overdueOnly: 'true' } },
      adminCommissionsResponseSchema,
      client,
    );
    expect(new Set(data.map((c) => c.worker.id)).size).toBe(2);
    await signIn('01300000102');
    expect((await mine()).meta.overdue).toBe(true);
  });

  it('uses the new rate for jobs confirmed later, not for older ones', async () => {
    await settings('PATCH', { defaultRateBps: 1_500 });
    await signIn('01300000102');
    const before = (await mine()).data;
    expect(before.some((c) => c.rateBps === 1_500)).toBe(false);

    await signIn('01300000101');
    const { data } = await client.get('/bookings', { params: { status: 'COMPLETED' } });
    await client.post(`/bookings/${data.data[0].id}/confirm`, { paymentMethod: 'CASH' });
    await signIn('01300000102');
    expect((await mine()).data[0]).toMatchObject({ rateBps: 1_500 });
  });

  it('keeps workers out', async () => {
    await signIn('01300000102');
    await expect(settings()).rejects.toMatchObject({ status: 403 });
  });
});
