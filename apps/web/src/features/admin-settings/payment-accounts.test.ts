import { dataResponse, paymentAccountsSchema, type PaymentAccounts } from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { parseAccount, toAccountValues, withAccount } from './payment-accounts';

const bank = {
  bankName: 'নকল ব্যাংক',
  branch: 'নকল শাখা',
  accountName: 'নকল নাম',
  accountNumber: '০০০০-১২৩৪ ৫৬',
};

describe('parseAccount', () => {
  it('cleans the numbers and keeps only that method', () => {
    expect(parseAccount('BKASH', { number: '০১৩০০-০০০৯০৯', type: 'AGENT' })).toEqual({
      ok: true,
      accounts: { BKASH: { number: '+8801300000909', type: 'AGENT' } },
    });
    expect(parseAccount('BANK_TRANSFER', { ...bank, routingNumber: ' ' })).toEqual({
      ok: true,
      accounts: { BANK_TRANSFER: { ...bank, accountNumber: '0000123456' } },
    });
  });

  it('wants 12 digits for Rocket and 11 for the others', () => {
    const type = 'PERSONAL';
    expect(parseAccount('ROCKET', { number: '013000009091', type }).ok).toBe(true);
    expect(parseAccount('ROCKET', { number: '01300000909', type }).ok).toBe(false);
    expect(parseAccount('NAGAD', { number: '013000009091', type }).ok).toBe(false);
  });

  it('says what is wrong in Bangla, field by field', () => {
    expect(parseAccount('BKASH', {})).toEqual({
      ok: false,
      errors: { number: 'এই ঘরটা খালি রাখা যাবে না', type: 'অ্যাকাউন্টের ধরন বাছুন' },
    });
    expect(
      parseAccount('BANK_TRANSFER', { ...bank, branch: 'ক'.repeat(101), routingNumber: '123' }),
    ).toEqual({
      ok: false,
      errors: {
        branch: '১০০ অক্ষরের বেশি লেখা যাবে না',
        routingNumber: 'রাউটিং নম্বর ৯ সংখ্যার',
      },
    });
  });

  it('gives back what was saved when nothing is changed', () => {
    const saved: PaymentAccounts = { NAGAD: { number: '+8801300000901', type: 'MERCHANT' } };
    expect(parseAccount('NAGAD', toAccountValues('NAGAD', saved))).toEqual({
      ok: true,
      accounts: saved,
    });
    expect(toAccountValues('BKASH', saved)).toEqual({});
  });
});

describe('payment accounts (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const schema = dataResponse(paymentAccountsSchema);
  const read = async () => (await apiRequest({ url: '/payment-accounts' }, schema, client)).data;
  const put = (data: PaymentAccounts) =>
    apiRequest({ url: '/admin/settings/payment-accounts', method: 'PUT', data }, schema, client);

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('changes or turns off one method, and the worker sees it', async () => {
    const before = await read();
    const rocket: PaymentAccounts = { ROCKET: { number: '013000009091', type: 'PERSONAL' } };
    await put(withAccount(withAccount(before, 'ROCKET', rocket), 'BKASH', undefined));

    await signIn('01300000102');
    const after = await read();
    expect(after).toEqual({
      NAGAD: before.NAGAD,
      BANK_TRANSFER: before.BANK_TRANSFER,
      ...rocket,
    });
    expect(after).not.toHaveProperty('BKASH');
  });

  it('starts from the seed again after a reset', async () => {
    await put({});
    expect(await read()).toEqual({});
    resetMockDb();
    await signIn('01300000100');
    expect(Object.keys(await read())).toContain('BKASH');
  });

  it('keeps workers out', async () => {
    await signIn('01300000102');
    await expect(put({})).rejects.toMatchObject({ status: 403 });
  });
});
