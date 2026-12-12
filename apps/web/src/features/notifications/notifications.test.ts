import {
  NOTIFICATION_RECIPIENTS,
  NOTIFICATION_TYPES,
  adminOrderSchema,
  bookingSummarySchema,
  complaintSchema,
  dataResponse,
  markAllReadResultSchema,
  notificationSchema,
  notificationsResponseSchema,
  paginatedResponse,
  unreadCountSchema,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { badgeText, notificationHref, withRead } from './notifications';

const ID = '0193b3c4-0000-7000-8000-000000000001';

describe('where a notification leads', () => {
  it('opens the booking or order in the reader’s own area', () => {
    const booking = { type: 'BOOKING_CANCELLED', data: { bookingId: ID } } as const;
    expect(notificationHref(booking, false)).toBe(`/booking/${ID}`);
    expect(notificationHref(booking, true)).toBe(`/admin/bookings/${ID}`);
    const order = { type: 'ORDER_CANCELLED', data: { orderId: ID } } as const;
    expect(notificationHref(order, false)).toBe(`/orders/${ID}`);
    expect(notificationHref(order, true)).toBe(`/admin/orders/${ID}`);
  });

  it('does not open a job that was taken away, or an event without its id', () => {
    const data = { bookingId: ID };
    expect(notificationHref({ type: 'BOOKING_UNASSIGNED', data }, false)).toBe('/jobs');
    expect(notificationHref({ type: 'ORDER_PLACED', data: null }, true)).toBeNull();
  });

  it('never sends anyone to the other side’s pages', () => {
    const data = { bookingId: ID, orderId: ID, workerId: ID };
    for (const type of NOTIFICATION_TYPES) {
      const to = NOTIFICATION_RECIPIENTS[type];
      if (to.includes('ADMINS')) expect(notificationHref({ type, data }, true)).toMatch(/^\/admin/);
      if (to.some((role) => role !== 'ADMINS')) {
        expect(notificationHref({ type, data }, false)).not.toMatch(/^\/admin/);
      }
    }
  });
});

describe('unread', () => {
  it('keeps the number on the bell short', () => {
    expect([badgeText(3), badgeText(99), badgeText(100)]).toEqual(['৩', '৯৯', '৯৯+']);
  });

  it('marks one or all, and keeps when a read one was read', () => {
    const at = '2026-12-12T10:00:00.000Z';
    const old = '2026-12-01T10:00:00.000Z';
    const row = (id: string, readAt: string | null) =>
      ({
        id,
        readAt,
        type: 'ORDER_PLACED',
        title: '',
        body: '',
        data: null,
        createdAt: old,
      }) as const;
    const page = {
      data: [row('a', null), row('b', null), row('c', old)],
      meta: { nextCursor: null, unreadCount: 2 },
    };
    const list = { pages: [page], pageParams: [undefined] };
    const times = (id?: string) => withRead(list, at, id).pages[0]?.data.map((n) => n.readAt);
    expect(times('b')).toEqual([null, at, old]);
    expect(times()).toEqual([at, at, old]);
  });
});

describe('notifications (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const get = async (params = {}) =>
    apiRequest({ url: '/notifications', params }, notificationsResponseSchema, client);
  const unread = async () =>
    (
      await apiRequest(
        { url: '/notifications/unread-count' },
        dataResponse(unreadCountSchema),
        client,
      )
    ).data.count;
  const newest = async () => (await get()).data[0];
  const CUSTOMER = '01300000101';
  const WORKER = '01300000102';
  const ADMIN = '01300000100';
  const booking = async (status: string) =>
    (
      await apiRequest(
        { url: '/bookings', params: { status } },
        paginatedResponse(bookingSummarySchema),
        client,
      )
    ).data[0]!;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn(CUSTOMER));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lists the caller’s own, newest first, page by page', async () => {
    const { data, meta } = await get();
    const times = data.map((n) => Date.parse(n.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(meta.unreadCount).toBe(data.filter((n) => n.readAt === null).length);
    expect(await unread()).toBe(meta.unreadCount);

    const first = await get({ limit: 2 });
    const second = await get({ limit: 2, cursor: first.meta.nextCursor });
    expect([...first.data, ...second.data].map((n) => n.id)).toEqual(
      data.slice(0, 4).map((n) => n.id),
    );
    await signIn(WORKER);
    const theirs = (await get()).data.map((n) => n.id);
    expect(data.some((n) => theirs.includes(n.id))).toBe(false);
  });

  it('marks one, then all; not somebody else’s', async () => {
    const before = await unread();
    const [first] = (await get({ unreadOnly: true })).data;
    const read = { url: `/notifications/${first!.id}/read`, method: 'POST' };
    const { data } = await apiRequest(read, dataResponse(notificationSchema), client);
    expect(data.readAt).not.toBeNull();
    expect(await unread()).toBe(before - 1);
    const all = await apiRequest(
      { url: '/notifications/read-all', method: 'POST' },
      dataResponse(markAllReadResultSchema),
      client,
    );
    expect(all.data.updated).toBe(before - 1);
    expect(await unread()).toBe(0);

    await signIn(WORKER);
    await expect(apiRequest(read, dataResponse(notificationSchema), client)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('tells the other side of a booking, not the one who acted', async () => {
    const done = await booking('COMPLETED');
    const before = await unread();
    await client.post(`/bookings/${done.id}/confirm`, { paymentMethod: 'CASH' });
    expect(await unread()).toBe(before);
    await signIn(WORKER);
    expect(await newest()).toMatchObject({
      type: 'BOOKING_CONFIRMED',
      data: { bookingId: done.id },
      readAt: null,
    });
    expect((await newest())?.body).toContain('কমিশন');
  });

  it('tells the admin that a worker gave a job back', async () => {
    await signIn(WORKER);
    const job = await booking('ASSIGNED');
    await client.post(`/bookings/${job.id}/reject`, { reason: 'অন্য কাজ আছে' });
    await signIn(ADMIN);
    const told = await newest();
    expect(told).toMatchObject({ type: 'BOOKING_REJECTED', data: { bookingId: job.id } });
    expect(told?.body).toContain('অন্য কাজ আছে');
  });

  it('tells the buyer what the admin did with the order', async () => {
    await signIn(ADMIN);
    const { data: orders } = await apiRequest(
      { url: '/admin/orders', params: { status: 'PLACED' } },
      paginatedResponse(adminOrderSchema),
      client,
    );
    const cash = orders.find((o) => o.paymentMethod === 'CASH')!;
    const before = await unread();
    await client.post(`/admin/orders/${cash.id}/confirm`, {});
    expect(await unread()).toBe(before);
    await signIn(CUSTOMER);
    expect(await newest()).toMatchObject({ type: 'ORDER_CONFIRMED', data: { orderId: cash.id } });
  });

  it('sends a complaint to the admin and the decision back', async () => {
    const description = 'অ্যাপে টাকার হিসাব মিলছে না';
    const { data: complaint } = await apiRequest(
      { url: '/complaints', method: 'POST', data: { description } },
      dataResponse(complaintSchema),
      client,
    );
    await signIn(ADMIN);
    expect(await newest()).toMatchObject({
      type: 'COMPLAINT_RECEIVED',
      data: { complaintId: complaint.id },
    });
    const decide = (data: unknown) => client.patch(`/admin/complaints/${complaint.id}`, data);
    await decide({ status: 'IN_REVIEW' });
    await signIn(CUSTOMER);
    expect((await newest())?.type).not.toBe('COMPLAINT_RESOLVED');
    await signIn(ADMIN);
    await decide({ status: 'RESOLVED', resolution: 'হিসাব ঠিক করা হয়েছে।' });
    await signIn(CUSTOMER);
    const told = await newest();
    expect(told?.type).toBe('COMPLAINT_RESOLVED');
    expect(told?.body).toContain('হিসাব ঠিক করা হয়েছে।');
  });
});
