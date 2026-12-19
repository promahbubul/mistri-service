import { toBanglaDigits, type Notification, type NotificationsResponse } from '@/contracts';

/** What the infinite list query keeps. */
export interface NotificationPages {
  pages: NotificationsResponse[];
  pageParams: unknown[];
}

/** The admin reads them inside the admin menu, everyone else on the site. */
export const notificationsPath = (admin: boolean) =>
  admin ? '/admin/notifications' : '/notifications';

/** The page a notification is about, or null when there is none to open. */
export function notificationHref(
  { type, data }: Pick<Notification, 'type' | 'data'>,
  admin: boolean,
): string | null {
  const { bookingId, orderId, workerId, complaintId, settlementId } = data ?? {};
  switch (type) {
    case 'BOOKING_UNASSIGNED':
      // The job is not theirs any more, so its page would say "not found".
      return '/jobs';
    case 'WORKER_APPLIED':
      return workerId ? `/admin/workers/${workerId}` : '/admin/workers';
    case 'WORKER_APPROVED':
    case 'WORKER_REJECTED':
    case 'WORKER_SUSPENDED':
    case 'WORKER_REINSTATED':
    case 'WORKER_BLOCKED':
      return '/dashboard';
    case 'SETTLEMENT_SUBMITTED':
      return settlementId ? `/admin/settlements/${settlementId}` : '/admin/settlements';
    case 'COMMISSION_OVERDUE_SUMMARY':
      return '/admin/commissions';
    case 'SETTLEMENT_VERIFIED':
    case 'SETTLEMENT_REJECTED':
    case 'COMMISSION_OVERDUE':
    case 'COMMISSION_WAIVED':
      return '/commissions';
    case 'COMPLAINT_RECEIVED':
      return complaintId ? `/admin/complaints/${complaintId}` : '/admin/complaints';
    case 'COMPLAINT_RESOLVED':
      return '/complaints';
    default:
      if (bookingId) return admin ? `/admin/bookings/${bookingId}` : `/booking/${bookingId}`;
      if (orderId) return admin ? `/admin/orders/${orderId}` : `/orders/${orderId}`;
      return null;
  }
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
