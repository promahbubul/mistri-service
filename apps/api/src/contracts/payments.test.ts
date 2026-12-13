import { describe, expect, it } from 'vitest';

import {
  CUSTOMER_PAYMENT_METHODS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_METHODS,
  createSettlementBodySchema,
  listSettlementsQuerySchema,
  paymentAccountsSchema,
  reviewSettlementBodySchema,
  settlementSchema,
  trxIdSchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const COMMISSION = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const USER = '0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b';

const body = {
  commissionIds: [COMMISSION],
  amount: 24_000,
  method: 'BKASH',
  trxId: ' 9a7b6c5d4e ',
  senderAccount: '01712-345678',
};

describe('payment methods', () => {
  it('include Rocket and bank transfer with Bangla labels', () => {
    expect(PAYMENT_METHODS).toEqual(['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK_TRANSFER']);
    expect(PAYMENT_METHOD_LABELS.ROCKET).toBe('রকেট');
    expect(PAYMENT_METHOD_LABELS.BANK_TRANSFER).toBe('ব্যাংক ট্রান্সফার');
  });

  it('never accept cash for commission, never bank transfer from customers', () => {
    expect(SETTLEMENT_METHODS).not.toContain('CASH');
    expect(CUSTOMER_PAYMENT_METHODS).not.toContain('BANK_TRANSFER');
  });
});

describe('trxIdSchema', () => {
  it('trims and upper-cases', () => {
    expect(trxIdSchema.parse(' 9a7b6c5d4e ')).toBe('9A7B6C5D4E');
  });

  it.each(['abc', 'TRX ID 123', 'ট্রানজেকশন', 'A'.repeat(65)])('rejects %s', (value) => {
    expect(trxIdSchema.safeParse(value).success).toBe(false);
  });
});

describe('createSettlementBodySchema', () => {
  it('normalises a bKash sender number to E.164', () => {
    expect(createSettlementBodySchema.parse(body)).toEqual({
      ...body,
      trxId: '9A7B6C5D4E',
      senderAccount: '+8801712345678',
    });
  });

  it('accepts a 12-digit Rocket number and keeps it local', () => {
    const result = createSettlementBodySchema.parse({
      ...body,
      method: 'ROCKET',
      senderAccount: '017123456789',
    });
    expect(result.senderAccount).toBe('017123456789');
  });

  it('keeps a bank account as written', () => {
    const result = createSettlementBodySchema.parse({
      ...body,
      method: 'BANK_TRANSFER',
      trxId: 'FT-2612100001',
      senderAccount: 'DBBL 123.456.789',
      proofKey: `payment-proof/${USER}/${COMMISSION}`,
    });
    expect(result.senderAccount).toBe('DBBL 123.456.789');
  });

  it('rejects a wrong wallet number with a Bangla message on senderAccount', () => {
    const result = createSettlementBodySchema.safeParse({ ...body, senderAccount: '12345' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['senderAccount']);
  });

  it.each([
    { method: 'CASH' },
    { amount: 0 },
    { amount: 10.5 },
    { commissionIds: [] },
    { commissionIds: [COMMISSION, COMMISSION] },
    { commissionIds: ['not-an-id'] },
    { senderAccount: '' },
    { proofKey: 'https://evil.example/x.png' },
    { trxId: '' },
  ])('rejects %j', (change) => {
    expect(createSettlementBodySchema.safeParse({ ...body, ...change }).success).toBe(false);
  });
});

describe('reviewSettlementBodySchema', () => {
  it('verifies without a note', () => {
    expect(reviewSettlementBodySchema.safeParse({ decision: 'VERIFIED' }).success).toBe(true);
  });

  it('needs a reason to reject', () => {
    const result = reviewSettlementBodySchema.safeParse({ decision: 'REJECTED', note: ' ' });
    expect(result.error?.issues[0]?.path).toEqual(['note']);
    expect(result.error?.issues[0]?.message).toBe('প্রত্যাখ্যানের কারণ লিখুন');
    expect(
      reviewSettlementBodySchema.safeParse({ decision: 'REJECTED', note: 'TrxID পাওয়া যায়নি' })
        .success,
    ).toBe(true);
  });
});

describe('paymentAccountsSchema', () => {
  it('accepts any subset of methods and normalises wallet numbers', () => {
    expect(
      paymentAccountsSchema.parse({
        BKASH: { number: '01700000000', type: 'PERSONAL' },
        BANK_TRANSFER: {
          bankName: 'Example Bank',
          branch: 'Fulbaria',
          accountName: 'Mistri 24/7',
          accountNumber: '1234567890',
          routingNumber: '123456789',
        },
      }),
    ).toEqual({
      BKASH: { number: '+8801700000000', type: 'PERSONAL' },
      BANK_TRANSFER: {
        bankName: 'Example Bank',
        branch: 'Fulbaria',
        accountName: 'Mistri 24/7',
        accountNumber: '1234567890',
        routingNumber: '123456789',
      },
    });
    expect(paymentAccountsSchema.parse({})).toEqual({});
  });

  it.each([
    { BKASH: { number: '12345', type: 'PERSONAL' } },
    { NAGAD: { number: '01700000000', type: 'SAVINGS' } },
    { ROCKET: { number: '01700000000', type: 'PERSONAL' } },
    {
      BANK_TRANSFER: { bankName: 'X', branch: 'Y', accountName: 'Z', accountNumber: 'abc' },
    },
  ])('rejects %j', (value) => {
    expect(paymentAccountsSchema.safeParse(value).success).toBe(false);
  });
});

describe('OpenAPI', () => {
  it('exposes the settlement schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/commissions/settlements',
      request: {
        body: { content: { 'application/json': { schema: createSettlementBodySchema } } },
      },
      responses: {
        201: {
          description: 'Created',
          content: { 'application/json': { schema: settlementSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'get',
      path: '/payment-accounts',
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: paymentAccountsSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'CreateSettlementBody',
        'Settlement',
        'SettlementMethod',
        'PaymentAccounts',
      ]),
    );
  });
});

describe('listSettlementsQuerySchema', () => {
  it('takes the pagination query and an optional status', () => {
    expect(listSettlementsQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(listSettlementsQuerySchema.parse({ status: 'PENDING', limit: '50' })).toEqual({
      status: 'PENDING',
      limit: 50,
    });
  });

  it('refuses an unknown status and a limit over 100', () => {
    expect(listSettlementsQuerySchema.safeParse({ status: 'DONE' }).success).toBe(false);
    expect(listSettlementsQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});
