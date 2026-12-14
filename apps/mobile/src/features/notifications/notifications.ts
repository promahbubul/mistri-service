import { toBanglaDigits, type Notification, type NotificationsResponse } from '@/contracts';
import { router, type Href } from 'expo-router';

/** What the infinite list query keeps. */
export interface NotificationPages {
  pages: NotificationsResponse[];
  pageParams: unknown[];
}

export interface Target {
  href: Href;
  /** A tab is already there under the other screens: go back to it, not on top of them. */
  tab?: boolean;
}

/** The screen a notification is about, or null when there is none to open. */
export function notificationTarget({
  type,
  data,
}: Pick<Notification, 'type' | 'data'>): Target | null {
  const { bookingId, orderId } = data ?? {};
  switch (type) {
    case 'BOOKING_UNASSIGNED':
      // The job is not theirs any more, so its screen would say "not found".
      return { href: '/jobs', tab: true };
    case 'WORKER_APPROVED':
    case 'WORKER_REJECTED':
    case 'WORKER_SUSPENDED':
    case 'WORKER_REINSTATED':
    case 'WORKER_BLOCKED':
      return { href: '/dashboard', tab: true };
    case 'SETTLEMENT_VERIFIED':
    case 'SETTLEMENT_REJECTED':
    case 'COMMISSION_OVERDUE':
    case 'COMMISSION_WAIVED':
      return { href: '/commissions' };
    case 'REVIEW_RECEIVED':
      return { href: '/my-ratings' };
    case 'COMPLAINT_RESOLVED':
      return { href: '/complaints' };
    default:
      if (bookingId) return { href: { pathname: '/booking/[id]', params: { id: bookingId } } };
      if (orderId) return { href: { pathname: '/orders/[id]', params: { id: orderId } } };
      return null;
  }
}

export function openTarget({ href, tab }: Target): void {
  if (tab) router.dismissTo(href);
  else router.push(href);
}

/** The number on the bell: "৩", or "৯৯+" when it would not fit. */
export const badgeText = (count: number) =>
  count > 99 ? `${toBanglaDigits(99)}+` : toBanglaDigits(count);

/** The loaded pages with one notification (or all, without an id) read at `readAt`. */
export function withRead(list: NotificationPages, readAt: string, id?: string): NotificationPages {
  const read = (n: Notification): Notification =>
    n.readAt === null && (id === undefined || n.id === id) ? { ...n, readAt } : n;
  return { ...list, pages: list.pages.map((page) => ({ ...page, data: page.data.map(read) })) };
}
