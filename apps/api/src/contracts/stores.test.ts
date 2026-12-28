import { describe, expect, it } from 'vitest';

import { createStoreBodySchema, storeSalesQuerySchema } from './index.ts';

describe('store bodies', () => {
  it('fills defaults and turns blanks and local phones into stored values', () => {
    expect(
      createStoreBodySchema.parse({ nameBn: ' রহিম স্টোর ', phone: '01712345678', address: ' ' }),
    ).toEqual({
      nameBn: 'রহিম স্টোর',
      ownerName: null,
      phone: '+8801712345678',
      address: null,
      note: null,
      isActive: true,
    });
  });

  it('needs a name', () => {
    expect(createStoreBodySchema.safeParse({ nameBn: ' ' }).success).toBe(false);
  });
});

describe('store sales query', () => {
  it('takes Dhaka days and an optional store', () => {
    expect(
      storeSalesQuerySchema.parse({ from: '2026-11-01', to: '2026-11-30', storeId: '3' }),
    ).toEqual({ from: '2026-11-01', to: '2026-11-30', storeId: 3 });
  });

  it('refuses a reversed or too long range', () => {
    const reversed = storeSalesQuerySchema.safeParse({ from: '2026-11-30', to: '2026-11-01' });
    expect(reversed.error?.issues[0]?.path).toEqual(['to']);
    expect(storeSalesQuerySchema.safeParse({ from: '2025-01-01', to: '2026-12-31' }).success).toBe(
      false,
    );
  });
});
