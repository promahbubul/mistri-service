/**
 * Notification and push contract (Phase G, M13a).
 *
 * Every event has one NotificationType. `buildNotification(type, params)` gives the Bangla title
 * and body, `NOTIFICATION_RECIPIENTS` says who gets it. The api writes one `notifications` row per
 * recipient inside the event's transaction, then sends Expo push AFTER the commit (decision E4).
 *
 * NOT checked here (apps/api must do it in the service):
 * - recipients: everyone in `NOTIFICATION_RECIPIENTS[type]` except the user who caused the event
 *   (ADMINS = every ACTIVE admin)
 * - a user sees and marks only their own notifications (404 NOT_FOUND otherwise)
 * - push: up to PUSH_MAX_ATTEMPTS tries; on Expo `DeviceNotRegistered` delete that token; a failed
 *   push never fails the request, the in-app notification stays
 * - push tokens: one row per token (unique). Registering a token that belongs to another user
 *   moves it to the caller. Keep at most PUSH_TOKENS_MAX_PER_USER per user, dropping the oldest
 *   `lastSeenAt`. Logout calls DELETE /push-tokens/:token.
 * - the daily cron deletes notifications older than NOTIFICATION_RETENTION_DAYS (decision E5)
 */
import { z } from 'zod';

import type { BookingAction } from './booking-transitions.ts';
import { idSchema, paginationQuerySchema } from './common.ts';
import { devicePlatformSchema } from './enums.ts';
import { formatTaka, toBanglaDigits } from './format.ts';
import type { OrderAction } from './shop.ts';
import type { WorkerAction } from './worker-status.ts';

export const NOTIFICATION_RETENTION_DAYS = 90;
/** The app polls the unread count this often while open (no sockets on Hostinger). */
export const NOTIFICATIONS_POLL_SECONDS = 30;
export const PUSH_MAX_ATTEMPTS = 3;
export const PUSH_TOKENS_MAX_PER_USER = 5;
/** Column sizes in `notifications`. */
export const NOTIFICATION_TITLE_MAX_LENGTH = 150;
export const NOTIFICATION_BODY_MAX_LENGTH = 500;

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });
/** `?unreadOnly=true|false`. Not z.coerce.boolean(), which turns the string "false" into true. */
const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

// ── Types and recipients ────────────────────────────────────────────────

export const NOTIFICATION_TYPES = [
  // bookings
  'BOOKING_CREATED',
  'BOOKING_ASSIGNED',
  'BOOKING_ACCEPTED',
  'BOOKING_REJECTED',
  'BOOKING_UNASSIGNED',
  'BOOKING_STARTED',
  'BOOKING_COMPLETED',
  'BOOKING_CONFIRMED',
  'BOOKING_DISPUTED',
  'BOOKING_RESOLVED',
  'BOOKING_CANCELLED',
  // worker account
  'WORKER_APPLIED',
  'WORKER_APPROVED',
  'WORKER_REJECTED',
  'WORKER_SUSPENDED',
  'WORKER_REINSTATED',
  'WORKER_BLOCKED',
  // money
  'SETTLEMENT_SUBMITTED',
  'SETTLEMENT_VERIFIED',
  'SETTLEMENT_REJECTED',
  'COMMISSION_OVERDUE',
  'COMMISSION_OVERDUE_SUMMARY',
  'COMMISSION_WAIVED',
  // feedback
  'REVIEW_RECEIVED',
  'COMPLAINT_RECEIVED',
  'COMPLAINT_RESOLVED',
  // shop (M15)
  'ORDER_PLACED',
  'ORDER_CONFIRMED',
  'ORDER_READY_FOR_PICKUP',
  'ORDER_OUT_FOR_DELIVERY',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'ORDER_PAYMENT_REJECTED',
  // written by an admin
  'ANNOUNCEMENT',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES).meta({ id: 'NotificationType' });

/**
 * Who receives a notification. CUSTOMER / WORKER = the booking's customer / assigned worker
 * (for worker-account and money events: that worker), ADMINS = every active admin,
 * RAISER = whoever filed the complaint, BUYER = whoever placed the shop order,
 * AUDIENCE = the group the admin chose (POST /admin/notifications).
 */
export type NotificationRecipient =
  'CUSTOMER' | 'WORKER' | 'ADMINS' | 'RAISER' | 'BUYER' | 'AUDIENCE';

export const NOTIFICATION_RECIPIENTS: Record<NotificationType, readonly NotificationRecipient[]> = {
  BOOKING_CREATED: ['ADMINS'],
  BOOKING_ASSIGNED: ['WORKER'],
  BOOKING_ACCEPTED: ['CUSTOMER'],
  BOOKING_REJECTED: ['ADMINS'],
  BOOKING_UNASSIGNED: ['WORKER'],
  BOOKING_STARTED: ['CUSTOMER'],
  BOOKING_COMPLETED: ['CUSTOMER'],
  BOOKING_CONFIRMED: ['WORKER'],
  BOOKING_DISPUTED: ['ADMINS', 'WORKER'],
  BOOKING_RESOLVED: ['CUSTOMER', 'WORKER'],
  BOOKING_CANCELLED: ['CUSTOMER', 'WORKER', 'ADMINS'],
  WORKER_APPLIED: ['ADMINS'],
  WORKER_APPROVED: ['WORKER'],
  WORKER_REJECTED: ['WORKER'],
  WORKER_SUSPENDED: ['WORKER'],
  WORKER_REINSTATED: ['WORKER'],
  WORKER_BLOCKED: ['WORKER'],
  SETTLEMENT_SUBMITTED: ['ADMINS'],
  SETTLEMENT_VERIFIED: ['WORKER'],
  SETTLEMENT_REJECTED: ['WORKER'],
  COMMISSION_OVERDUE: ['WORKER'],
  COMMISSION_OVERDUE_SUMMARY: ['ADMINS'],
  COMMISSION_WAIVED: ['WORKER'],
  REVIEW_RECEIVED: ['WORKER'],
  COMPLAINT_RECEIVED: ['ADMINS'],
  COMPLAINT_RESOLVED: ['RAISER'],
  ORDER_PLACED: ['ADMINS'],
  ORDER_CONFIRMED: ['BUYER'],
  ORDER_READY_FOR_PICKUP: ['BUYER'],
  ORDER_OUT_FOR_DELIVERY: ['BUYER'],
  ORDER_DELIVERED: ['BUYER'],
  ORDER_CANCELLED: ['BUYER', 'ADMINS'],
  ORDER_PAYMENT_REJECTED: ['BUYER'],
  ANNOUNCEMENT: ['AUDIENCE'],
};

/** Notification for each booking action (M11b). */
export const BOOKING_ACTION_NOTIFICATIONS: Record<BookingAction, NotificationType> = {
  ASSIGN: 'BOOKING_ASSIGNED',
  ACCEPT: 'BOOKING_ACCEPTED',
  REJECT: 'BOOKING_REJECTED',
  UNASSIGN: 'BOOKING_UNASSIGNED',
  START: 'BOOKING_STARTED',
  COMPLETE: 'BOOKING_COMPLETED',
  CONFIRM: 'BOOKING_CONFIRMED',
  DISPUTE: 'BOOKING_DISPUTED',
  RESOLVE: 'BOOKING_RESOLVED',
  CANCEL: 'BOOKING_CANCELLED',
};

/** Notification for each worker account action (M10a). */
export const WORKER_ACTION_NOTIFICATIONS: Record<WorkerAction, NotificationType> = {
  APPROVE: 'WORKER_APPROVED',
  REJECT: 'WORKER_REJECTED',
  REAPPLY: 'WORKER_APPLIED',
  SUSPEND: 'WORKER_SUSPENDED',
  REINSTATE: 'WORKER_REINSTATED',
  BLOCK: 'WORKER_BLOCKED',
  UNBLOCK: 'WORKER_REINSTATED',
};

/** Notification for each order action (M15). */
export const ORDER_ACTION_NOTIFICATIONS: Record<OrderAction, NotificationType> = {
  CONFIRM: 'ORDER_CONFIRMED',
  MARK_READY: 'ORDER_READY_FOR_PICKUP',
  DISPATCH: 'ORDER_OUT_FOR_DELIVERY',
  DELIVER: 'ORDER_DELIVERED',
  CANCEL: 'ORDER_CANCELLED',
};

// ── Text ────────────────────────────────────────────────────────────────

/** Values the texts may use. Missing values fall back to neutral wording. */
export interface NotificationParams {
  bookingNo?: string;
  skillName?: string;
  workerName?: string;
  workerCode?: string;
  customerName?: string;
  /** Poisha. */
  amount?: number;
  reason?: string;
  rating?: number;
  orderNo?: string;
  /** How many (e.g. workers in a summary). */
  count?: number;
  /** ANNOUNCEMENT: the admin wrote both. */
  title?: string;
  message?: string;
}

const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

/** "বুকিং B26-000123", or just "বুকিং" when the number is missing. */
const booking = (p: NotificationParams) => (p.bookingNo ? `বুকিং ${p.bookingNo}` : 'বুকিং');

/** "অর্ডার O26-000123", or just "অর্ডার" when the number is missing. */
const order = (p: NotificationParams) => (p.orderNo ? `অর্ডার ${p.orderNo}` : 'অর্ডার');

const TEXTS: Record<NotificationType, (p: NotificationParams) => [string, string]> = {
  BOOKING_CREATED: (p) => [
    'নতুন বুকিং',
    `${p.skillName ?? 'নতুন'} কাজের ${booking(p)} এসেছে। মিস্ত্রী বরাদ্দ দিন।`,
  ],
  BOOKING_ASSIGNED: (p) => [
    'নতুন কাজ',
    `আপনাকে ${p.skillName ? `${p.skillName} কাজের ` : 'একটা '}${booking(p)} দেওয়া হয়েছে। গ্রহণ বা প্রত্যাখ্যান করুন।`,
  ],
  BOOKING_ACCEPTED: (p) => [
    'আপনার বুকিং নিশ্চিত',
    `মিস্ত্রী: ${p.workerName ?? 'বরাদ্দকৃত মিস্ত্রী'}। এখন অ্যাপ থেকে ফোন করতে পারবেন।`,
  ],
  BOOKING_REJECTED: (p) => [
    'মিস্ত্রী কাজটি নেননি',
    `${booking(p)} আবার বরাদ্দ দিতে হবে।${p.reason ? ` কারণ: ${p.reason}` : ''}`,
  ],
  BOOKING_UNASSIGNED: (p) => [
    'কাজ সরিয়ে নেওয়া হয়েছে',
    `${booking(p)} আপনার কাছ থেকে সরানো হয়েছে।${p.reason ? ` কারণ: ${p.reason}` : ''}`,
  ],
  BOOKING_STARTED: (p) => [
    'কাজ শুরু হয়েছে',
    `${p.workerName ?? 'মিস্ত্রী'} ${booking(p)}-এর কাজ শুরু করেছেন।`,
  ],
  BOOKING_COMPLETED: (p) => [
    'কাজ শেষ, নিশ্চিত করুন',
    `কাজ শেষ হয়েছে বলে জানানো হয়েছে।${p.amount !== undefined ? ` বিল ${formatTaka(p.amount)}।` : ''} নিশ্চিত করুন।`,
  ],
  BOOKING_CONFIRMED: (p) => [
    'গ্রাহক কাজ নিশ্চিত করেছেন',
    `${booking(p)} সম্পন্ন।${p.amount !== undefined ? ` কমিশন ${formatTaka(p.amount)} বকেয়া হিসেবে যোগ হয়েছে।` : ''}`,
  ],
  BOOKING_DISPUTED: (p) => [
    'বুকিংয়ে অভিযোগ',
    `${booking(p)}-এ গ্রাহক অভিযোগ করেছেন। অ্যাডমিন দেখছেন।`,
  ],
  BOOKING_RESOLVED: (p) => ['অভিযোগের নিষ্পত্তি হয়েছে', `${booking(p)}-এর বিরোধ নিষ্পত্তি হয়েছে।`],
  BOOKING_CANCELLED: (p) => [
    'বুকিং বাতিল',
    `${booking(p)} বাতিল করা হয়েছে।${p.reason ? ` কারণ: ${p.reason}` : ''}`,
  ],
  WORKER_APPLIED: (p) => [
    'মিস্ত্রীর নতুন আবেদন',
    `${p.workerName ?? 'একজন মিস্ত্রী'} আবেদন করেছেন। NID যাচাই করে অনুমোদন দিন।`,
  ],
  WORKER_APPROVED: (p) => [
    'আপনার অ্যাকাউন্ট যাচাইকৃত',
    `অভিনন্দন!${p.workerCode ? ` আপনার আইডি ${p.workerCode}।` : ''} এখন থেকে কাজ পাবেন।`,
  ],
  WORKER_REJECTED: (p) => [
    'আবেদন গ্রহণ হয়নি',
    `${p.reason ? `কারণ: ${p.reason}। ` : ''}তথ্য ঠিক করে আবার আবেদন করতে পারবেন।`,
  ],
  WORKER_SUSPENDED: (p) => [
    'অ্যাকাউন্ট সাময়িক নিষ্ক্রিয়',
    `এখন নতুন কাজ পাবেন না।${p.reason ? ` কারণ: ${p.reason}` : ''}`,
  ],
  WORKER_REINSTATED: () => ['অ্যাকাউন্ট আবার চালু', 'আপনি আবার কাজ পাবেন।'],
  WORKER_BLOCKED: (p) => [
    'অ্যাকাউন্ট ব্লক করা হয়েছে',
    p.reason ? `কারণ: ${p.reason}` : 'সাহায্যের জন্য অফিসে যোগাযোগ করুন।',
  ],
  SETTLEMENT_SUBMITTED: (p) => [
    'কমিশন পরিশোধ জমা',
    `${p.workerName ?? 'একজন মিস্ত্রী'}${p.amount !== undefined ? ` ${formatTaka(p.amount)}` : ''} পাঠিয়েছেন। TrxID মিলিয়ে যাচাই করুন।`,
  ],
  SETTLEMENT_VERIFIED: (p) => [
    'পরিশোধ যাচাই হয়েছে',
    `আপনার${p.amount !== undefined ? ` ${formatTaka(p.amount)}` : ''} পরিশোধ গ্রহণ করা হয়েছে। ধন্যবাদ।`,
  ],
  SETTLEMENT_REJECTED: (p) => [
    'পরিশোধ মেলেনি',
    `${p.reason ? `কারণ: ${p.reason}। ` : ''}সঠিক TrxID দিয়ে আবার জমা দিন।`,
  ],
  COMMISSION_OVERDUE: (p) => [
    'কমিশন বকেয়া পরিশোধ করুন',
    `আপনার মোট বকেয়া${p.amount !== undefined ? ` ${formatTaka(p.amount)}` : ''}। দ্রুত পরিশোধ না করলে নতুন কাজ বন্ধ থাকবে।`,
  ],
  COMMISSION_OVERDUE_SUMMARY: (p) => [
    'বকেয়া কমিশনের তালিকা',
    `${p.count !== undefined ? `${toBanglaDigits(p.count)} জন` : 'কয়েকজন'} মিস্ত্রীর বকেয়া সীমা পার হয়েছে${p.amount !== undefined ? `, মোট ${formatTaka(p.amount)}` : ''}। কমিশন পেজে দেখুন।`,
  ],
  COMMISSION_WAIVED: (p) => ['কমিশন মওকুফ', `${booking(p)}-এর কমিশন মওকুফ করা হয়েছে।`],
  REVIEW_RECEIVED: (p) => [
    'নতুন রিভিউ',
    p.rating !== undefined
      ? `${p.customerName ?? 'একজন গ্রাহক'} আপনাকে ${toBanglaDigits(p.rating)}★ দিয়েছেন।`
      : `${p.customerName ?? 'একজন গ্রাহক'} আপনাকে রিভিউ দিয়েছেন।`,
  ],
  COMPLAINT_RECEIVED: (p) => [
    'নতুন অভিযোগ',
    `${p.bookingNo ? `বুকিং ${p.bookingNo}-এ ` : ''}একটা অভিযোগ এসেছে। দেখে ব্যবস্থা নিন।`,
  ],
  COMPLAINT_RESOLVED: (p) => [
    'আপনার অভিযোগের উত্তর',
    p.reason ? `সিদ্ধান্ত: ${p.reason}` : 'আপনার অভিযোগ দেখা হয়েছে।',
  ],
  ORDER_PLACED: (p) => [
    'শপে নতুন অর্ডার',
    `${order(p)} এসেছে${p.amount !== undefined ? ` (${formatTaka(p.amount)})` : ''}। দেখে নিশ্চিত করুন।`,
  ],
  ORDER_CONFIRMED: (p) => ['অর্ডার নিশ্চিত', `আপনার ${order(p)} নিশ্চিত হয়েছে। প্রস্তুত হলে জানানো হবে।`],
  ORDER_READY_FOR_PICKUP: (p) => ['অর্ডার প্রস্তুত', `আপনার ${order(p)} প্রস্তুত। দোকান থেকে নিয়ে যান।`],
  ORDER_OUT_FOR_DELIVERY: (p) => ['অর্ডার পথে আছে', `আপনার ${order(p)} পৌঁছে দিতে রওনা হয়েছে।`],
  ORDER_DELIVERED: (p) => ['অর্ডার পৌঁছেছে', `আপনার ${order(p)} বুঝিয়ে দেওয়া হয়েছে। ধন্যবাদ।`],
  ORDER_CANCELLED: (p) => [
    'অর্ডার বাতিল',
    `${order(p)} বাতিল করা হয়েছে।${p.reason ? ` কারণ: ${p.reason}` : ''}`,
  ],
  ORDER_PAYMENT_REJECTED: (p) => [
    'পেমেন্ট মেলেনি',
    `${order(p)}-এর টাকা মেলানো যায়নি।${p.reason ? ` কারণ: ${p.reason}।` : ''} সঠিক TrxID আবার দিন।`,
  ],
  ANNOUNCEMENT: (p) => [p.title ?? 'নোটিশ', p.message ?? 'মিস্ত্রী ২৪/৭ থেকে নতুন নোটিশ।'],
};

/** Bangla title and body for a notification, clipped to the column sizes. */
export function buildNotification(
  type: NotificationType,
  params: NotificationParams = {},
): { title: string; body: string } {
  const [title, body] = TEXTS[type](params);
  return {
    title: clip(title, NOTIFICATION_TITLE_MAX_LENGTH),
    body: clip(body.replace(/\s+/g, ' ').trim(), NOTIFICATION_BODY_MAX_LENGTH),
  };
}

/** Notifications created before this are deleted by the daily cron. */
export function notificationRetentionCutoff(now: Date): Date {
  return new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60_000);
}

// ── Responses ───────────────────────────────────────────────────────────

/** What the app opens when the notification is tapped. Only ids, never personal data. */
export const notificationDataSchema = z
  .object({
    bookingId: idSchema.optional(),
    workerId: idSchema.optional(),
    commissionId: idSchema.optional(),
    settlementId: idSchema.optional(),
    complaintId: idSchema.optional(),
    orderId: idSchema.optional(),
  })
  .meta({ id: 'NotificationData' });
export type NotificationData = z.infer<typeof notificationDataSchema>;

export const notificationSchema = z
  .object({
    id: idSchema,
    type: notificationTypeSchema,
    title: z.string(),
    body: z.string(),
    data: notificationDataSchema.nullable(),
    readAt: timestampSchema.nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'Notification' });
export type Notification = z.infer<typeof notificationSchema>;

// ── GET /notifications ──────────────────────────────────────────────────

export const listNotificationsQuerySchema = paginationQuerySchema
  .extend({ unreadOnly: booleanQuery.optional() })
  .meta({ id: 'ListNotificationsQuery' });
export type ListNotificationsQuery = z.output<typeof listNotificationsQuerySchema>;

export const notificationsResponseSchema = z
  .object({
    data: z.array(notificationSchema).meta({ description: 'Newest first.' }),
    meta: z.object({
      nextCursor: z.string().nullable(),
      unreadCount: z.number().int().nonnegative(),
    }),
  })
  .meta({ id: 'NotificationsResponse' });
export type NotificationsResponse = z.infer<typeof notificationsResponseSchema>;

// ── GET /notifications/unread-count (polled) ────────────────────────────

export const unreadCountSchema = z
  .object({ count: z.number().int().nonnegative() })
  .meta({ id: 'UnreadCount' });
export type UnreadCount = z.infer<typeof unreadCountSchema>;

// ── POST /notifications/:id/read, POST /notifications/read-all ──────────

/** Response of read-all: how many were marked. Marking an already read one is not an error. */
export const markAllReadResultSchema = z
  .object({ updated: z.number().int().nonnegative() })
  .meta({ id: 'MarkAllReadResult' });
export type MarkAllReadResult = z.infer<typeof markAllReadResultSchema>;

// ── POST /admin/notifications (ADMIN only) ──────────────────────────────

export const ANNOUNCEMENT_AUDIENCES = ['ALL', 'CUSTOMER', 'WORKER'] as const;
export const announcementAudienceSchema = z
  .enum(ANNOUNCEMENT_AUDIENCES)
  .meta({ id: 'AnnouncementAudience' });
export type AnnouncementAudience = z.infer<typeof announcementAudienceSchema>;

export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  ALL: 'সব গ্রাহক আর মিস্ত্রী',
  CUSTOMER: 'শুধু গ্রাহক',
  WORKER: 'শুধু মিস্ত্রী',
};

/** One text to every ACTIVE user of the audience. Audit NOTIFICATION_SENT. Cannot be taken back. */
export const sendAnnouncementBodySchema = z
  .object({
    audience: announcementAudienceSchema,
    title: z.string().trim().min(3, 'শিরোনাম লিখুন').max(80, 'শিরোনাম ৮০ অক্ষরের মধ্যে লিখুন'),
    message: z
      .string()
      .trim()
      .min(5, 'কী জানাতে চান, লিখুন')
      .max(NOTIFICATION_BODY_MAX_LENGTH, `${NOTIFICATION_BODY_MAX_LENGTH} অক্ষরের মধ্যে লিখুন`),
  })
  .meta({ id: 'SendAnnouncementBody' });
export type SendAnnouncementBody = z.infer<typeof sendAnnouncementBodySchema>;

export const announcementResultSchema = z
  .object({ recipients: z.number().int().nonnegative() })
  .meta({ id: 'AnnouncementResult' });
export type AnnouncementResult = z.infer<typeof announcementResultSchema>;

// ── Push tokens: POST /push-tokens, DELETE /push-tokens/:token ──────────

/** Expo push token, e.g. ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]. */
export const expoPushTokenSchema = z
  .string()
  .trim()
  .max(255)
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/, 'সঠিক পুশ টোকেন নয়')
  .meta({ id: 'ExpoPushToken', example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' });

export const registerPushTokenBodySchema = z
  .object({ token: expoPushTokenSchema, platform: devicePlatformSchema })
  .meta({ id: 'RegisterPushTokenBody' });
export type RegisterPushTokenBody = z.infer<typeof registerPushTokenBodySchema>;

/** Path param of DELETE /push-tokens/:token (the app sends it with encodeURIComponent). */
export const pushTokenParamsSchema = z.object({ token: expoPushTokenSchema });

/** The `data` sent with an Expo push, so a tap opens the same screen as the in-app list. */
export function pushData(notification: {
  id: string;
  type: NotificationType;
  data: NotificationData | null;
}): Record<string, string> {
  return { notificationId: notification.id, type: notification.type, ...notification.data };
}
