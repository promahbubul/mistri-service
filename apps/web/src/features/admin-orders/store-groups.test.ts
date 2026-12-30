import type { AdminOrderItem, StoreRef } from '@/contracts';
import { describe, expect, it } from 'vitest';

import { itemsByStore } from './store-groups';

const OWN: StoreRef = { id: 1, nameBn: 'নিজের দোকান', isOwn: true };
const RAHIM: StoreRef = { id: 2, nameBn: 'রহিম হার্ডওয়্যার', isOwn: false };

const line = (id: string, store: StoreRef): AdminOrderItem => ({
  id,
  productId: id,
  nameBn: id,
  unitPrice: 1_000,
  quantity: 1,
  lineTotal: 1_000,
  imageUrl: null,
  store,
});

describe('itemsByStore', () => {
  it('puts our own store first and keeps the order of the lines', () => {
    const groups = itemsByStore([line('a', RAHIM), line('b', OWN), line('c', RAHIM)]);
    expect(groups.map((group) => group.store.id)).toEqual([1, 2]);
    expect(groups[1]?.items.map((item) => item.id)).toEqual(['a', 'c']);
  });
});
