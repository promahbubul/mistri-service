import type { AdminProduct } from '@/contracts';

import {
  changedProduct,
  NEW_PRODUCT,
  productFormSchema,
  toFormValues,
  toProductBody,
} from './schemas';

const WIRE: AdminProduct = {
  id: '1',
  nameBn: 'ইলেকট্রিক তার',
  description: null,
  price: 3_500,
  unit: 'METER',
  stock: 100,
  images: [{ key: 'products/a.jpg', url: 'https://cdn.example.com/a.jpg' }],
  skills: [
    {
      id: 1,
      slug: 'electrician',
      nameBn: 'ইলেকট্রিশিয়ান',
      nameEn: 'Electrician',
      icon: 'zap',
      imageUrl: null,
      group: 'MISTRI',
      isRemote: false,
    },
  ],
  store: { id: 1, nameBn: 'নিজের দোকান', isOwn: true },
  costPrice: 2_800,
  isActive: true,
  sortOrder: 0,
  createdAt: '2026-12-01T04:00:00.000Z',
  updatedAt: '2026-12-01T04:00:00.000Z',
};

const photo = (key: string) => ({ key, uri: `file:///${key}` });
const valid = {
  ...NEW_PRODUCT,
  nameBn: ' তার ',
  price: '৩৫.৫',
  costPrice: '২৮',
  storeId: '2',
  stock: '১,০০০',
  skillIds: [1],
  images: [photo('a')],
};

describe('product form: store and cost price', () => {
  it('turns the store and the cost price in taka into the api body', () => {
    expect(toProductBody(productFormSchema.parse(valid), true)).toMatchObject({
      price: 3_550,
      costPrice: 2_800,
      storeId: 2,
      stock: 1_000,
    });
  });

  it('asks for a store and takes a blank cost price as none', () => {
    const issues = productFormSchema.safeParse({ ...valid, storeId: '' }).error?.issues ?? [];
    expect(issues.map((issue) => issue.path[0])).toEqual(['storeId']);
    expect(productFormSchema.parse({ ...valid, costPrice: ' ' }).costPrice).toBeNull();
    const bad = productFormSchema.safeParse({ ...valid, costPrice: '২৮.৫০৫' }).error?.issues ?? [];
    expect(bad.map((issue) => issue.path[0])).toEqual(['costPrice']);
  });

  it('never sends a cost price for a manager', () => {
    const body = toProductBody(productFormSchema.parse(valid), false);
    expect(body).not.toHaveProperty('costPrice');
    // A manager's product has no cost price, and leaving it out is no change.
    const { costPrice: _hidden, ...seenByManager } = WIRE;
    const same = toProductBody(productFormSchema.parse(toFormValues(seenByManager)), false);
    expect(changedProduct(seenByManager, same)).toBeNull();
  });

  it('sends only what changed', () => {
    const same = toProductBody(productFormSchema.parse(toFormValues(WIRE)), true);
    expect(changedProduct(WIRE, same)).toBeNull();
    expect(changedProduct(WIRE, { ...same, storeId: 2, costPrice: null })).toEqual({
      storeId: 2,
      costPrice: null,
    });
  });
});
