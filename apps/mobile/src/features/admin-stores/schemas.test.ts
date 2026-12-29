import type { Store } from '@/contracts';

import { changedStore, NEW_STORE, storeFormSchema, toStoreFormValues } from './schemas';

const SAVED: Store = {
  id: 2,
  nameBn: 'রহিম হার্ডওয়্যার',
  isOwn: false,
  ownerName: 'রহিম',
  phone: '+8801712345678',
  address: null,
  note: null,
  isActive: true,
  productCount: 3,
  createdAt: '2026-12-01T04:00:00.000Z',
  updatedAt: '2026-12-01T04:00:00.000Z',
};

describe('store form', () => {
  it('turns blanks into null and a local number into +880…', () => {
    expect(
      storeFormSchema.parse({ ...NEW_STORE, nameBn: ' করিম স্টোর ', phone: '01712345678' }),
    ).toEqual({
      nameBn: 'করিম স্টোর',
      ownerName: null,
      phone: '+8801712345678',
      address: null,
      note: null,
      isActive: true,
    });
    expect(storeFormSchema.safeParse(NEW_STORE).error?.issues[0]?.path).toEqual(['nameBn']);
  });

  it('sends only what changed', () => {
    expect(toStoreFormValues(SAVED).phone).toBe('01712345678');
    const same = storeFormSchema.parse(toStoreFormValues(SAVED));
    expect(changedStore(SAVED, same)).toBeNull();
    expect(changedStore(SAVED, { ...same, address: 'বাজার', isActive: false })).toEqual({
      address: 'বাজার',
      isActive: false,
    });
  });
});
