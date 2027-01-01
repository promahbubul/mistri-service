import type { ContactMessage } from '@/contracts';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AdminContactMessageListView } from './admin-contact-message-list-view';

const mockMessages: ContactMessage[] = [
  {
    id: '0194a1b2-0000-7000-8000-000000000001',
    name: 'রহিম উদ্দিন',
    phone: '+8801300000801',
    area: 'ফুলবাড়ীয়া',
    topic: 'PRODUCT',
    message: 'সিমেন্টের দাম জানতে চাই।',
    status: 'NEW',
    handledBy: null,
    handledAt: null,
    createdAt: '2026-12-31T04:30:00.000Z',
  },
  {
    id: '0194a1b2-0000-7000-8000-000000000002',
    name: 'করিম স্টোর',
    phone: '+8801300000802',
    area: 'ত্রিশাল',
    topic: 'SHOP_PARTNER',
    message: 'আমার দোকানের পণ্য বিক্রি করতে চাই।',
    status: 'DONE',
    handledBy: { id: '0194a1b2-0000-7000-8000-0000000000aa', name: 'অ্যাডমিন' },
    handledAt: '2026-12-31T06:00:00.000Z',
    createdAt: '2026-12-30T09:15:00.000Z',
  },
];

const mockMutate = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => false, replace: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock('../hooks', () => ({
  useAdminContactMessages: () => ({
    isPending: false,
    isError: false,
    isRefetching: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    data: { pages: [{ data: mockMessages, meta: { nextCursor: null } }] },
    refetch: jest.fn(),
    fetchNextPage: jest.fn(),
  }),
  useSetContactMessageStatus: () => ({ mutate: mockMutate, isPending: false }),
}));

describe('AdminContactMessageListView', () => {
  it('shows each message with its topic, status and who resolved it', async () => {
    await render(<AdminContactMessageListView />);
    expect(screen.getByText('সিমেন্টের দাম জানতে চাই।')).toBeTruthy();
    expect(screen.getByText('পণ্য ও কেনাকাটা')).toBeTruthy();
    expect(screen.getByText('নতুন')).toBeTruthy();
    expect(screen.getByText('সমাধান করেছেন: অ্যাডমিন')).toBeTruthy();
  });

  it('offers the next steps for the status and sends the chosen one', async () => {
    await render(<AdminContactMessageListView />);
    expect(screen.getByText('দেখা হয়েছে')).toBeTruthy();
    expect(screen.getByText('আবার খুলুন')).toBeTruthy();
    fireEvent.press(screen.getByText('দেখা হয়েছে'));
    expect(mockMutate).toHaveBeenCalledWith(
      { id: mockMessages[0]?.id, status: 'READ' },
      expect.anything(),
    );
  });
});
