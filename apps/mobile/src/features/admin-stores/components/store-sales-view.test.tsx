import type { StoreSales } from '@/contracts';
import { render, screen } from '@testing-library/react-native';

import { StoreSalesView } from './store-sales-view';

const mockOwn = { id: 1, nameBn: 'নিজের দোকান', isOwn: true };
const mockRahim = { id: 2, nameBn: 'রহিম হার্ডওয়্যার', isOwn: false };
const mockSales: StoreSales = {
  totals: {
    quantity: 6,
    revenue: 45_000,
    cost: 31_000,
    profit: 10_000,
    unpricedQuantity: 1,
    payable: 15_000,
  },
  stores: [
    {
      store: mockOwn,
      quantity: 4,
      revenue: 30_000,
      cost: 16_000,
      profit: 10_000,
      unpricedQuantity: 1,
      payable: 0,
    },
    {
      store: mockRahim,
      quantity: 2,
      revenue: 15_000,
      cost: 15_000,
      profit: 0,
      unpricedQuantity: 0,
      payable: 15_000,
    },
  ],
  products: [
    {
      productId: '9',
      nameBn: 'সুইচ',
      store: mockRahim,
      quantity: 2,
      revenue: 15_000,
      cost: 15_000,
      profit: 0,
      unpricedQuantity: 0,
    },
  ],
};

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => false, replace: jest.fn() },
}));
jest.mock('../hooks', () => ({
  useStores: () => ({ data: [] }),
  useStoreSales: () => ({
    isPending: false,
    isError: false,
    isPlaceholderData: false,
    data: mockSales,
  }),
}));
jest.mock('@/features/admin-reports/hooks', () => ({
  useDownloadReport: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isError: false,
  }),
}));

describe('StoreSalesView', () => {
  it('shows the totals, what each store is owed and the products', async () => {
    await render(<StoreSalesView />);
    expect(screen.getByText('৳৪৫০')).toBeTruthy();
    expect(screen.getByText('অন্য দোকানের পাওনা')).toBeTruthy();
    // Only the other shop is owed something; our own store has no such line.
    expect(screen.getAllByText('দোকানের পাওনা')).toHaveLength(1);
    expect(screen.getByText('সুইচ')).toBeTruthy();
    expect(screen.getByText(/১টির কেনা দাম দেওয়া নেই/)).toBeTruthy();
  });
});
