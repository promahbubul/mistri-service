import { describe, expect, it } from 'vitest';

import {
  BOOKING_ACTIONS,
  BOOKING_ACTION_NOTIFICATIONS,
  NOTIFICATION_BODY_MAX_LENGTH,
  NOTIFICATION_RECIPIENTS,
  NOTIFICATION_RETENTION_DAYS,
  NOTIFICATION_TITLE_MAX_LENGTH,
  NOTIFICATION_TYPES,
  WORKER_ACTIONS,
  WORKER_ACTION_NOTIFICATIONS,
  buildNotification,
  expoPushTokenSchema,
  listNotificationsQuerySchema,
  notificationRetentionCutoff,
  notificationSchema,
  notificationsResponseSchema,
  pushData,
  registerPushTokenBodySchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const TOKEN = 'ExponentPushToken[AbC123_xyz-0]';

describe('notification types', () => {
  it('fit the notifications.type column and are unique', () => {
    expect(new Set(NOTIFICATION_TYPES).size).toBe(NOTIFICATION_TYPES.length);
    for (const type of NOTIFICATION_TYPES) expect(type.length).toBeLessThanOrEqual(50);
  });

  it('every type has at least one recipient', () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(NOTIFICATION_RECIPIENTS[type].length).toBeGreaterThan(0);
    }
  });

  it('every booking and worker action maps to a type', () => {
    for (const action of BOOKING_ACTIONS) {
      expect(NOTIFICATION_TYPES).toContain(BOOKING_ACTION_NOTIFICATIONS[action]);
    }
    for (const action of WORKER_ACTIONS) {
      expect(NOTIFICATION_TYPES).toContain(WORKER_ACTION_NOTIFICATIONS[action]);
    }
  });

  it('sends the job to the worker and the confirmation to the customer', () => {
    expect(NOTIFICATION_RECIPIENTS.BOOKING_ASSIGNED).toEqual(['WORKER']);
    expect(NOTIFICATION_RECIPIENTS.BOOKING_ACCEPTED).toEqual(['CUSTOMER']);
    expect(NOTIFICATION_RECIPIENTS.BOOKING_CREATED).toEqual(['ADMINS']);
    expect(NOTIFICATION_RECIPIENTS.COMPLAINT_RESOLVED).toEqual(['RAISER']);
  });
});

describe('buildNotification', () => {
  it('matches the story texts', () => {
    expect(buildNotification('BOOKING_ACCEPTED', { workerName: 'মোঃ আব্দুল করিম' })).toEqual({
      title: 'আপনার বুকিং নিশ্চিত',
      body: 'মিস্ত্রী: মোঃ আব্দুল করিম। এখন অ্যাপ থেকে ফোন করতে পারবেন।',
    });
    expect(buildNotification('WORKER_APPROVED', { workerCode: 'M247-001' }).body).toBe(
      'অভিনন্দন! আপনার আইডি M247-001। এখন থেকে কাজ পাবেন।',
    );
    expect(buildNotification('BOOKING_COMPLETED', { amount: 240_000 }).body).toBe(
      'কাজ শেষ হয়েছে বলে জানানো হয়েছে। বিল ৳২,৪০০। নিশ্চিত করুন।',
    );
  });

  it('uses the booking number and reason when given', () => {
    const text = buildNotification('BOOKING_CANCELLED', {
      bookingNo: 'B26-000123',
      reason: 'গ্রাহক বাড়িতে নেই',
    });
    expect(text.body).toBe('বুকিং B26-000123 বাতিল করা হয়েছে। কারণ: গ্রাহক বাড়িতে নেই');
  });

  it('reads well with no params at all', () => {
    for (const type of NOTIFICATION_TYPES) {
      const { title, body } = buildNotification(type);
      expect(title.length).toBeGreaterThan(0);
      expect(body.length).toBeGreaterThan(0);
      expect(body).not.toMatch(/undefined|null|\s{2}|\s-এর|\s।/);
    }
  });

  it('shows the rating in Bangla digits', () => {
    expect(buildNotification('REVIEW_RECEIVED', { customerName: 'রহিমা', rating: 5 }).body).toBe(
      'রহিমা আপনাকে ৫★ দিয়েছেন।',
    );
  });

  it('clips long text to the column sizes', () => {
    const { title, body } = buildNotification('BOOKING_CANCELLED', { reason: 'ক'.repeat(1000) });
    expect(title.length).toBeLessThanOrEqual(NOTIFICATION_TITLE_MAX_LENGTH);
    expect(body.length).toBe(NOTIFICATION_BODY_MAX_LENGTH);
    expect(body.endsWith('…')).toBe(true);
  });
});

describe('retention', () => {
  it('keeps 90 days', () => {
    const now = new Date('2026-12-31T00:00:00.000Z');
    expect(NOTIFICATION_RETENTION_DAYS).toBe(90);
    expect(notificationRetentionCutoff(now).toISOString()).toBe('2026-10-02T00:00:00.000Z');
  });
});

describe('push tokens', () => {
  it('accepts Expo tokens and trims them', () => {
    expect(expoPushTokenSchema.parse(` ${TOKEN} `)).toBe(TOKEN);
    expect(expoPushTokenSchema.safeParse('ExpoPushToken[abc]').success).toBe(true);
  });

  it.each([
    '',
    'abc',
    'ExponentPushToken[]',
    'ExponentPushToken[a b]',
    'FCM:abc',
    `ExponentPushToken[${'a'.repeat(300)}]`,
  ])('rejects %s', (token) => {
    expect(expoPushTokenSchema.safeParse(token).success).toBe(false);
  });

  it('needs a platform', () => {
    expect(
      registerPushTokenBodySchema.safeParse({ token: TOKEN, platform: 'ANDROID' }).success,
    ).toBe(true);
    expect(registerPushTokenBodySchema.safeParse({ token: TOKEN }).success).toBe(false);
    expect(registerPushTokenBodySchema.safeParse({ token: TOKEN, platform: 'LINUX' }).success).toBe(
      false,
    );
  });
});

describe('list and responses', () => {
  const notification = {
    id: ID,
    type: 'BOOKING_ASSIGNED',
    title: 'নতুন কাজ',
    body: 'আপনাকে একটা বুকিং দেওয়া হয়েছে।',
    data: { bookingId: ID },
    readAt: null,
    createdAt: '2026-12-11T10:00:00.000Z',
  };

  it('read unreadOnly as a real boolean', () => {
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'false' })).toEqual({
      unreadOnly: false,
      limit: 20,
    });
    expect(listNotificationsQuerySchema.safeParse({ unreadOnly: '1' }).success).toBe(false);
  });

  it('parse a notification and the list with the unread count', () => {
    expect(notificationSchema.safeParse(notification).success).toBe(true);
    expect(notificationSchema.safeParse({ ...notification, type: 'UNKNOWN' }).success).toBe(false);
    expect(
      notificationsResponseSchema.safeParse({
        data: [notification],
        meta: { nextCursor: null, unreadCount: 1 },
      }).success,
    ).toBe(true);
  });

  it('push data carries ids only', () => {
    expect(pushData({ id: ID, type: 'BOOKING_ASSIGNED', data: { bookingId: ID } })).toEqual({
      notificationId: ID,
      type: 'BOOKING_ASSIGNED',
      bookingId: ID,
    });
    expect(pushData({ id: ID, type: 'WORKER_REINSTATED', data: null })).toEqual({
      notificationId: ID,
      type: 'WORKER_REINSTATED',
    });
  });
});

describe('OpenAPI', () => {
  it('exposes the notification schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/notifications',
      request: { query: listNotificationsQuerySchema },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: notificationsResponseSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'post',
      path: '/push-tokens',
      request: {
        body: { content: { 'application/json': { schema: registerPushTokenBodySchema } } },
      },
      responses: { 204: { description: 'Saved' } },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'NotificationsResponse',
        'Notification',
        'NotificationType',
        'NotificationData',
        'RegisterPushTokenBody',
        'ExpoPushToken',
      ]),
    );
  });
});
