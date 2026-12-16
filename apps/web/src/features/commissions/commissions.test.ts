import {
  commissionsResponseSchema,
  dataResponse,
  paymentAccountsSchema,
  settlementSchema,
  type Commission,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { formatRate } from './format';
import {
  chosenCommissions,
  emptySettlementForm,
  isPayable,
  settlementFormSchema,
  sumAmounts,
  type SettlementFormValues,
} from './schemas';

const id = (n: number) => `0193b3c4-0000-7000-8000-00000000600${n}`;

const commission = (n: number, changes: Partial<Commission> = {}): Commission => ({
  id: id(n),
  bookingId: id(9),
  bookingNo: `B26-00000${n}`,
  skill: {
    id: 1,
    slug: 'electrician',
    nameBn: 'ইলেকট্রিশিয়ান',
    nameEn: 'Electrician',
    icon: 'zap',
    imageUrl: null,
    group: 'MISTRI',
    isRemote: false,
  },
  confirmedAt: '2026-12-01T04:00:00.000Z',
  baseAmount: n * 100_000,
  rateBps: 1_000,
  amount: n * 10_000,
  status: 'DUE',
  settlementStatus: null,
  createdAt: '2026-12-01T04:00:00.000Z',
  ...changes,
});

describe('dues', () => {
  it('can be paid unless paid, waived or waiting for the admin', () => {
    expect(isPayable(commission(1))).toBe(true);
    expect(isPayable(commission(1, { settlementStatus: 'REJECTED' }))).toBe(true);
    expect(isPayable(commission(1, { settlementStatus: 'PENDING' }))).toBe(false);
    expect(isPayable(commission(1, { status: 'PAID', settlementStatus: 'VERIFIED' }))).toBe(false);
    expect(isPayable(commission(1, { status: 'WAIVED' }))).toBe(false);
  });

  it('adds up only the ticked ones that are still payable', () => {
    const payable = [commission(1), commission(2)];
    expect(sumAmounts(chosenCommissions(payable, [id(2), id(3)]))).toBe(20_000);
  });

  it('shows the rate in Bangla', () => {
    expect(formatRate(1_000)).toBe('১০%');
    expect(formatRate(1_250)).toBe('১২.৫%');
  });
});

describe('settlementFormSchema', () => {
  const schema = settlementFormSchema([commission(1), commission(2)]);
  const filled: SettlementFormValues = {
    ...emptySettlementForm([id(1), id(2)]),
    method: 'BKASH',
    trxId: ' 9a7b6c5d4e ',
    senderAccount: '০১৩০০০০০১০২',
  };
  const messages = (values: SettlementFormValues) =>
    Object.fromEntries(
      (schema.safeParse(values).error?.issues ?? []).map((i) => [i.path.join('.'), i.message]),
    );

  it('builds the body: the sum, an upper-case TrxID and one phone format', () => {
    expect(schema.parse(filled)).toEqual({
      commissionIds: [id(1), id(2)],
      amount: 30_000,
      method: 'BKASH',
      trxId: '9A7B6C5D4E',
      senderAccount: '+8801300000102',
    });
  });

  it('leaves out a due that is no longer payable', () => {
    const body = schema.parse({ ...filled, commissionIds: [id(1), id(3)] });
    expect(body.commissionIds).toEqual([id(1)]);
    expect(body.amount).toBe(10_000);
  });

  it('asks for every missing field at once', () => {
    expect(Object.keys(messages(emptySettlementForm([]))).sort()).toEqual([
      'commissionIds',
      'method',
      'senderAccount',
      'trxId',
    ]);
  });

  it('checks the sender by method', () => {
    expect(messages({ ...filled, senderAccount: '123' })).toHaveProperty('senderAccount');
    // Rocket numbers have a 12th check digit.
    expect(messages({ ...filled, method: 'ROCKET' })).toHaveProperty('senderAccount');
    expect(messages({ ...filled, method: 'ROCKET', senderAccount: '013000001023' })).toEqual({});
    expect(
      messages({ ...filled, method: 'BANK_TRANSFER', senderAccount: 'নকল ব্যাংক ১২৩' }),
    ).toEqual({});
  });
});

describe('mock commission API', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = (params: Record<string, unknown> = {}) =>
    apiRequest({ url: '/commissions', params }, commissionsResponseSchema, client);
  const pay = (commissions: Commission[], trxId: string) =>
    apiRequest(
      {
        url: '/commissions/settlements',
        method: 'POST',
        data: settlementFormSchema(commissions).parse({
          ...emptySettlementForm(commissions.map((c) => c.id)),
          method: 'BKASH',
          trxId,
          senderAccount: '01300000102',
        }),
      },
      dataResponse(settlementSchema),
      client,
    );

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000102'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('keeps the due totals whatever the filter', async () => {
    const all = await list();
    const paid = await list({ status: 'PAID' });
    expect(paid.data.length).toBeGreaterThan(0);
    expect(paid.data.every((c) => c.status === 'PAID')).toBe(true);
    expect(paid.meta.dueTotal).toBe(all.meta.dueTotal);
    expect(all.meta.overdue).toBe(false);
  });

  it('marks dues as waiting once paid, and refuses to take them twice', async () => {
    const payable = (await list({ status: 'DUE' })).data.filter(isPayable);
    const { data } = await pay(payable, 'TEST123456');
    expect(data).toMatchObject({ status: 'PENDING', amount: sumAmounts(payable) });
    expect((await list({ status: 'DUE' })).data.filter(isPayable)).toEqual([]);
    await expect(pay(payable, 'TEST999999')).rejects.toMatchObject({ code: 'COMMISSION_NOT_DUE' });
  });

  it('refuses a TrxID that was already used', async () => {
    const payable = (await list({ status: 'DUE' })).data.filter(isPayable);
    await expect(pay(payable, 'BK9C3D5F7H')).rejects.toMatchObject({
      status: 409,
      code: 'TRX_ID_ALREADY_USED',
    });
  });

  it('offers only the methods the platform has an account for', async () => {
    const accounts = await apiRequest(
      { url: '/payment-accounts' },
      dataResponse(paymentAccountsSchema),
      client,
    );
    expect(Object.keys(accounts.data)).toEqual(['BKASH', 'NAGAD', 'BANK_TRANSFER']);
  });

  it('flags the overdue worker and keeps customers out', async () => {
    await signIn('01300000105');
    expect((await list()).meta.overdue).toBe(true);
    await signIn('01300000101');
    await expect(list()).rejects.toMatchObject({ status: 403 });
  });

  it('adds a commission when the customer confirms a job', async () => {
    const before = (await list()).meta.dueCount;
    await signIn('01300000101');
    const { data } = await client.get('/bookings', { params: { status: 'COMPLETED' } });
    await client.post(`/bookings/${data.data[0].id}/confirm`, { paymentMethod: 'CASH' });
    await signIn('01300000102');
    expect((await list()).meta.dueCount).toBe(before + 1);
  });
});
