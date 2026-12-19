/**
 * Fake notifications for the MSW handlers: the /notifications routes, and the bookings, orders and
 * complaints that write them. Texts and recipients come from src/contracts, like the api.
 */
import {
  announcementResultSchema,
  BOOKING_ACTION_NOTIFICATIONS,
  NOTIFICATION_RECIPIENTS,
  ORDER_ACTION_NOTIFICATIONS,
  ORDER_ACTION_ROUTES,
  ORDER_ACTIONS,
  buildNotification,
  dataResponse,
  listNotificationsQuerySchema,
  markAllReadResultSchema,
  notificationSchema,
  notificationsResponseSchema,
  sendAnnouncementBodySchema,
  unreadCountSchema,
  type BookingAction,
  type Notification,
  type NotificationData,
  type NotificationParams,
  type NotificationRecipient,
  type NotificationType,
} from '@/contracts';

import type { StoredComplaint } from './admin-complaints';
import type { WorkerAccount } from './admin-workers';
import { fail, ok, page, validationError, type MockResult, type StoredBooking } from './bookings';
import type { StoredOrder } from './shop-orders';

export interface StoredNotification extends Notification {
  userId: string;
}

export interface NotifyInput {
  type: NotificationType;
  params: NotificationParams;
  data: NotificationData;
  /** User ids behind the recipient roles; ADMINS is looked up. */
  to: Partial<Record<Exclude<NotificationRecipient, 'ADMINS'>, string>>;
  /** Never told about their own action. */
  actorId?: string;
  /** These two only for the seed. */
  createdAt?: string;
  read?: boolean;
}

export function notify(
  store: StoredNotification[],
  accounts: readonly WorkerAccount[],
  { type, params, data, to, actorId, createdAt, read = false }: NotifyInput,
): void {
  const userIds = NOTIFICATION_RECIPIENTS[type].flatMap((role) =>
    role === 'ADMINS'
      ? accounts.filter((a) => a.user.role === 'ADMIN').map((a) => a.user.id)
      : (to[role] ?? []),
  );
  const at = createdAt ?? new Date().toISOString();
  for (const userId of new Set(userIds)) {
    if (userId === actorId) continue;
    store.push({
      id: crypto.randomUUID(),
      userId,
      type,
      ...buildNotification(type, params),
      data,
      readAt: read ? at : null,
      createdAt: at,
    });
  }
}

// ── What happened ───────────────────────────────────────────────────────

/** `action` is null for a new booking. `workerId`: who has the job, or had it until now. */
export function bookingEvent(
  booking: StoredBooking,
  action: BookingAction | null,
  workerId: string | null,
  accounts: readonly WorkerAccount[],
  commission?: number,
): NotifyInput {
  const worker = accounts.find((a) => a.worker && a.worker.id === workerId);
  const last = booking.timeline.at(-1);
  return {
    type: action ? BOOKING_ACTION_NOTIFICATIONS[action] : 'BOOKING_CREATED',
    params: {
      bookingNo: booking.bookingNo,
      skillName: booking.skill.nameBn,
      workerName: worker?.user.name ?? undefined,
      reason: last?.note ?? undefined,
      amount: action === 'CONFIRM' ? commission : (booking.finalAmount ?? undefined),
    },
    data: { bookingId: booking.id },
    to: { CUSTOMER: booking.customer.id, WORKER: worker?.user.id },
    actorId: last?.changedBy?.id,
  };
}

/** `route` is the last part of the path: "" for a new order. Null when nobody needs to know. */
export function orderEvent(
  order: StoredOrder,
  route: string,
  actorId?: string,
  note?: string,
): NotifyInput | null {
  const event = {
    params: {
      orderNo: order.orderNo,
      amount: order.total,
      reason: note ?? order.cancelledReason ?? undefined,
    },
    data: { orderId: order.id },
    to: { BUYER: order.buyer.id },
    actorId,
  };
  if (route === '') return { ...event, type: 'ORDER_PLACED' };
  if (route === 'payment') {
    return order.paymentStatus === 'FAILED' ? { ...event, type: 'ORDER_PAYMENT_REJECTED' } : null;
  }
  const action = ORDER_ACTIONS.find((name) => ORDER_ACTION_ROUTES[name] === route);
  return action ? { ...event, type: ORDER_ACTION_NOTIFICATIONS[action] } : null;
}

/** A new complaint, or the admin's decision on one. */
export function complaintEvent(complaint: StoredComplaint, actorId?: string): NotifyInput {
  return {
    type: complaint.resolvedAt ? 'COMPLAINT_RESOLVED' : 'COMPLAINT_RECEIVED',
    params: {
      bookingNo: complaint.booking?.bookingNo,
      reason: complaint.resolution ?? undefined,
    },
    data: { complaintId: complaint.id, bookingId: complaint.booking?.id },
    to: { RAISER: complaint.raisedBy.id },
    actorId,
  };
}

// ── Seed ────────────────────────────────────────────────────────────────

const HOUR = 60 * 60 * 1000;

/** A few for the customer (…101), the worker (…102) and the admin, about the seeded data. */
export function seedNotifications(
  accounts: readonly WorkerAccount[],
  bookings: readonly StoredBooking[],
  orders: readonly StoredOrder[],
  complaints: readonly StoredComplaint[],
): StoredNotification[] {
  const store: StoredNotification[] = [];
  const customerId = accounts.find((a) => a.user.phone === '+8801300000101')?.user.id;
  const workerUserId = accounts.find((a) => a.user.phone === '+8801300000102')?.user.id;
  const add = (event: NotifyInput | null, hoursAgo: number, read = false) => {
    const createdAt = new Date(Date.now() - hoursAgo * HOUR).toISOString();
    if (event) notify(store, accounts, { ...event, createdAt, read });
  };
  const booking = (status: StoredBooking['status'], action: BookingAction | null) => {
    const found = bookings.find((b) => b.status === status && b.customer.id === customerId);
    return found ? bookingEvent(found, action, found.worker?.id ?? null, accounts) : null;
  };
  const order = (wanted: (o: StoredOrder) => boolean, route: string, note?: string) => {
    const found = orders.find(wanted);
    return found ? orderEvent(found, route, undefined, note) : null;
  };
  const complaint = (wanted: (c: StoredComplaint) => boolean) => {
    const found = complaints.find(wanted);
    return found ? complaintEvent(found) : null;
  };
  const READ = true;

  add(booking('PENDING', null), 2);
  add(booking('ASSIGNED', 'ASSIGN'), 3);
  add(booking('COMPLETED', 'COMPLETE'), 4);
  add(booking('IN_PROGRESS', 'START'), 26, READ);
  add(booking('CONFIRMED', 'CONFIRM'), 24 * 9, READ);
  const rejectedReason = 'এই নম্বরে কোনো টাকা আসেনি';
  add(
    order((o) => o.paymentStatus === 'FAILED', 'payment', rejectedReason),
    6,
  );
  const onTheWay = order((o) => o.status === 'OUT_FOR_DELIVERY', ORDER_ACTION_ROUTES.DISPATCH);
  add(onTheWay, 20, READ);
  const newOrder = order((o) => o.status === 'PLACED', '');
  add(newOrder, 1);
  add(
    complaint((c) => c.resolvedAt !== null && c.raisedBy.id === customerId),
    24 * 9,
    READ,
  );
  const openComplaint = complaint((c) => c.status === 'OPEN');
  add(openComplaint, 5, READ);
  add(
    {
      type: 'SETTLEMENT_REJECTED',
      params: { reason: 'TrxID মেলেনি' },
      data: {},
      to: { WORKER: workerUserId },
    },
    48,
  );
  return store;
}

// ── Routes ──────────────────────────────────────────────────────────────

/** POST /admin/notifications: one text to every active user of the audience. */
export function announcementRoute(
  body: unknown,
  store: StoredNotification[],
  accounts: readonly WorkerAccount[],
): MockResult {
  const parsed = sendAnnouncementBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { audience, title, message } = parsed.data;
  const people = accounts.filter(
    ({ user }) =>
      user.status === 'ACTIVE' &&
      (audience === 'ALL' ? ['CUSTOMER', 'WORKER'].includes(user.role) : user.role === audience),
  );
  for (const { user } of people) {
    notify(store, accounts, {
      type: 'ANNOUNCEMENT',
      params: { title, message },
      data: {},
      to: { AUDIENCE: user.id },
    });
  }
  return ok(dataResponse(announcementResultSchema), { data: { recipients: people.length } }, 201);
}

/** `path` is what follows /notifications. Null when it is not a route. */
export function notificationRoute(
  method: string,
  path: string,
  query: Record<string, unknown>,
  userId: string,
  store: StoredNotification[],
): MockResult | null {
  const mine = store.filter((n) => n.userId === userId);
  const unread = mine.filter((n) => n.readAt === null);
  const now = new Date().toISOString();

  if (method === 'GET' && path === '') {
    const parsed = listNotificationsQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const rows = [...(parsed.data.unreadOnly ? unread : mine)].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
    const { data, meta } = page(rows, parsed.data);
    return ok(notificationsResponseSchema, { data, meta: { ...meta, unreadCount: unread.length } });
  }
  if (method === 'GET' && path === 'unread-count') {
    return ok(dataResponse(unreadCountSchema), { data: { count: unread.length } });
  }
  if (method === 'POST' && path === 'read-all') {
    for (const n of unread) n.readAt = now;
    return ok(dataResponse(markAllReadResultSchema), { data: { updated: unread.length } });
  }
  const id = /^([^/]+)\/read$/.exec(path)?.[1];
  if (method !== 'POST' || !id) return null;
  const notification = mine.find((n) => n.id === id);
  if (!notification) return fail(404, 'NOT_FOUND', 'নোটিফিকেশন পাওয়া যায়নি');
  notification.readAt ??= now;
  return ok(dataResponse(notificationSchema), { data: notification });
}
