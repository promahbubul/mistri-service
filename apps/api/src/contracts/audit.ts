/**
 * Audit log contract (Phase G, M13c). Decision E8: admins read, nobody edits or deletes.
 *
 * `AUDIT_ACTIONS` is every action the api writes to `audit_logs.action`. Booking and worker
 * actions follow the api's `BOOKING_${action}` / `WORKER_${action}` pattern, built here with
 * `bookingAuditAction()` / `workerAuditAction()` so both sides stay in step.
 *
 * NOT checked here (apps/api must do it in the service):
 * - GET /admin/audit-logs: ADMIN only, newest first, cursor pagination
 * - pass `before` / `after` through `redactAuditValue()` before writing AND before returning, so a
 *   password hash, NID number or token never reaches the log or the screen
 * - no update or delete route for audit logs
 */
import { z } from 'zod';

import type { BookingAction } from './booking-transitions.ts';
import { idSchema, paginationQuerySchema } from './common.ts';
import { roleSchema } from './enums.ts';
import type { OrderAction } from './shop.ts';
import type { WorkerAction } from './worker-status.ts';

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── Actions ─────────────────────────────────────────────────────────────

/** Worker actions done by an admin (REAPPLY is the worker's own: WORKER_REAPPLIED). */
type AdminWorkerAction = Exclude<WorkerAction, 'REAPPLY'>;

export type BookingAuditAction = `BOOKING_${BookingAction}`;
export type OrderAuditAction = `ORDER_${OrderAction}`;
export type WorkerAuditAction = `WORKER_${AdminWorkerAction}`;

export function bookingAuditAction(action: BookingAction): BookingAuditAction {
  return `BOOKING_${action}`;
}

export function orderAuditAction(action: OrderAction): OrderAuditAction {
  return `ORDER_${action}`;
}

export function workerAuditAction(action: AdminWorkerAction): WorkerAuditAction {
  return `WORKER_${action}`;
}

export type AuditAction =
  | 'USER_PASSWORD_CHANGED'
  | 'USER_DELETED'
  | 'USER_PASSWORD_RESET'
  | 'USER_PASSWORD_RESET_OTP'
  | 'SKILL_CREATED'
  | 'SKILL_UPDATED'
  | 'SKILL_DELETED'
  | 'AREA_CREATED'
  | 'AREA_UPDATED'
  | 'AREA_DELETED'
  | 'WORKER_APPLIED'
  | 'WORKER_REAPPLIED'
  | WorkerAuditAction
  | 'WORKER_NID_VIEWED'
  | 'WORKER_CERTIFICATE_VIEWED'
  | BookingAuditAction
  | 'BOOKING_CREATED'
  | 'BOOKING_UPDATED'
  | 'COMMISSION_CREATED'
  | 'COMMISSION_WAIVED'
  | 'SETTLEMENT_SUBMITTED'
  | 'SETTLEMENT_VERIFIED'
  | 'SETTLEMENT_REJECTED'
  | 'SETTING_UPDATED'
  | 'SMS_TEST_SENT'
  | 'SMS_KEY_VIEWED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'STAFF_CREATED'
  | 'STAFF_UPDATED'
  | 'WORKER_UPDATED'
  | 'ACCESS_BLOCK_CREATED'
  | 'ACCESS_BLOCK_REMOVED'
  | 'REVIEW_CREATED'
  | 'REVIEW_HIDDEN'
  | 'REVIEW_SHOWN'
  | 'NOTIFICATION_SENT'
  | 'COMPLAINT_STATUS_CHANGED'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'PRODUCT_DELETED'
  | 'STORE_CREATED'
  | 'STORE_UPDATED'
  | 'STORE_DELETED'
  | 'CONTACT_MESSAGE_UPDATED'
  | OrderAuditAction
  | 'ORDER_UPDATED'
  | 'ORDER_PAYMENT_VERIFIED'
  | 'ORDER_PAYMENT_REJECTED';

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  USER_PASSWORD_CHANGED: 'পাসওয়ার্ড বদল',
  USER_DELETED: 'অ্যাকাউন্ট মুছে ফেলা',
  USER_PASSWORD_RESET: 'পাসওয়ার্ড রিসেট (অ্যাডমিন)',
  USER_PASSWORD_RESET_OTP: 'পাসওয়ার্ড রিসেট (OTP)',
  SKILL_CREATED: 'বিভাগ যোগ',
  SKILL_UPDATED: 'বিভাগ বদল',
  SKILL_DELETED: 'বিভাগ মোছা',
  AREA_CREATED: 'এলাকা যোগ',
  AREA_UPDATED: 'এলাকা বদল',
  AREA_DELETED: 'এলাকা মোছা',
  WORKER_APPLIED: 'মিস্ত্রীর আবেদন',
  WORKER_REAPPLIED: 'মিস্ত্রীর আবার আবেদন',
  WORKER_APPROVE: 'মিস্ত্রী অনুমোদন',
  WORKER_REJECT: 'মিস্ত্রীর আবেদন প্রত্যাখ্যান',
  WORKER_SUSPEND: 'মিস্ত্রী সাময়িক নিষ্ক্রিয়',
  WORKER_REINSTATE: 'মিস্ত্রী আবার চালু',
  WORKER_BLOCK: 'মিস্ত্রী ব্লক',
  WORKER_UNBLOCK: 'মিস্ত্রীর ব্লক তোলা',
  WORKER_NID_VIEWED: 'NID দেখা',
  WORKER_CERTIFICATE_VIEWED: 'সার্টিফিকেট দেখা',
  BOOKING_ASSIGN: 'বুকিং বরাদ্দ',
  BOOKING_ACCEPT: 'বুকিং গ্রহণ',
  BOOKING_REJECT: 'বুকিং প্রত্যাখ্যান (মিস্ত্রী)',
  BOOKING_UNASSIGN: 'বরাদ্দ বাতিল',
  BOOKING_START: 'কাজ শুরু',
  BOOKING_COMPLETE: 'কাজ সম্পন্ন',
  BOOKING_CONFIRM: 'কাজ নিশ্চিত',
  BOOKING_DISPUTE: 'বিরোধ',
  BOOKING_RESOLVE: 'বিরোধ নিষ্পত্তি',
  BOOKING_CANCEL: 'বুকিং বাতিল',
  BOOKING_CREATED: 'গ্রাহকের হয়ে বুকিং',
  BOOKING_UPDATED: 'বুকিংয়ের তথ্য বদল',
  COMMISSION_CREATED: 'কমিশন তৈরি',
  COMMISSION_WAIVED: 'কমিশন মওকুফ',
  SETTLEMENT_SUBMITTED: 'কমিশন পরিশোধ জমা',
  SETTLEMENT_VERIFIED: 'পরিশোধ যাচাই',
  SETTLEMENT_REJECTED: 'পরিশোধ প্রত্যাখ্যান',
  SETTING_UPDATED: 'সেটিং বদল',
  SMS_TEST_SENT: 'টেস্ট SMS পাঠানো',
  SMS_KEY_VIEWED: 'SMS API key দেখা',
  USER_CREATED: 'অ্যাকাউন্ট খোলা (অ্যাডমিন)',
  USER_UPDATED: 'গ্রাহকের তথ্য বদল',
  STAFF_CREATED: 'স্টাফ যোগ',
  STAFF_UPDATED: 'স্টাফ বদল',
  WORKER_UPDATED: 'মিস্ত্রীর তথ্য বদল',
  ACCESS_BLOCK_CREATED: 'ব্লক যোগ',
  ACCESS_BLOCK_REMOVED: 'ব্লক তোলা',
  REVIEW_CREATED: 'রিভিউ',
  REVIEW_HIDDEN: 'রিভিউ লুকানো',
  REVIEW_SHOWN: 'রিভিউ আবার দেখানো',
  NOTIFICATION_SENT: 'সবাইকে নোটিশ',
  COMPLAINT_STATUS_CHANGED: 'অভিযোগের অবস্থা বদল',
  PRODUCT_CREATED: 'পণ্য যোগ',
  PRODUCT_UPDATED: 'পণ্য বদল',
  PRODUCT_DELETED: 'পণ্য মোছা',
  STORE_CREATED: 'দোকান যোগ',
  STORE_UPDATED: 'দোকান বদল',
  STORE_DELETED: 'দোকান মোছা',
  CONTACT_MESSAGE_UPDATED: 'যোগাযোগের বার্তার অবস্থা বদল',
  ORDER_CONFIRM: 'অর্ডার নিশ্চিত',
  ORDER_MARK_READY: 'অর্ডার প্রস্তুত',
  ORDER_DISPATCH: 'অর্ডার পাঠানো',
  ORDER_DELIVER: 'অর্ডার পৌঁছানো',
  ORDER_CANCEL: 'অর্ডার বাতিল',
  ORDER_UPDATED: 'অর্ডারের তথ্য বদল',
  ORDER_PAYMENT_VERIFIED: 'অর্ডারের পেমেন্ট যাচাই',
  ORDER_PAYMENT_REJECTED: 'অর্ডারের পেমেন্ট প্রত্যাখ্যান',
};

/** Every action the api writes (taken from the labels, so a missing label fails typecheck). */
export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_LABELS) as AuditAction[];

/** Bangla label for a stored action; unknown (older) values are shown as they are. */
export function auditActionLabel(action: string): string {
  return (AUDIT_ACTION_LABELS as Record<string, string>)[action] ?? action;
}

/** Values of `audit_logs.entity` (Prisma model names). */
export const AUDIT_ENTITIES = [
  'User',
  'Worker',
  'Skill',
  'Area',
  'Booking',
  'Commission',
  'CommissionSettlement',
  'Review',
  'Complaint',
  'AppSetting',
  'Product',
  'Store',
  'ContactMessage',
  'Order',
  'SmsLog',
  'AccessBlock',
  'Notification',
] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];
export const auditEntitySchema = z.enum(AUDIT_ENTITIES).meta({ id: 'AuditEntity' });

export const AUDIT_ENTITY_LABELS: Record<AuditEntity, string> = {
  User: 'ব্যবহারকারী',
  Worker: 'মিস্ত্রী',
  Skill: 'বিভাগ',
  Area: 'এলাকা',
  Booking: 'বুকিং',
  Commission: 'কমিশন',
  CommissionSettlement: 'কমিশন পরিশোধ',
  Review: 'রিভিউ',
  Complaint: 'অভিযোগ',
  AppSetting: 'সেটিং',
  Product: 'পণ্য',
  Store: 'দোকান',
  ContactMessage: 'যোগাযোগের বার্তা',
  Order: 'অর্ডার',
  SmsLog: 'SMS',
  AccessBlock: 'ব্লক তালিকা',
  Notification: 'নোটিশ',
};

// ── Redaction ───────────────────────────────────────────────────────────

/** Keys whose values never appear in a log: passwords, anything NID, tokens, secrets. */
const SECRET_KEY = /^(password|passwordHash|currentPassword|newPassword)$|^nid|token|secret/i;
export const REDACTED = '[গোপন]';

/** Deep copy of `value` with every secret key replaced by REDACTED. */
export function redactAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditValue);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      SECRET_KEY.test(key) ? REDACTED : redactAuditValue(inner),
    ]),
  );
}

// ── GET /admin/audit-logs ───────────────────────────────────────────────

export const adminListAuditLogsQuerySchema = paginationQuerySchema
  .extend({
    action: z.string().trim().min(1).max(50).optional(),
    entity: auditEntitySchema.optional(),
    entityId: z.string().trim().min(1).max(36).optional(),
    actorId: idSchema.optional(),
    from: timestampSchema.optional().meta({ description: 'createdAt ≥ from' }),
    to: timestampSchema.optional().meta({ description: 'createdAt < to' }),
  })
  .refine((query) => !query.from || !query.to || Date.parse(query.from) < Date.parse(query.to), {
    path: ['to'],
    message: 'শেষের তারিখ শুরুর পরে হতে হবে',
  })
  .meta({ id: 'AdminListAuditLogsQuery' });
export type AdminListAuditLogsQuery = z.output<typeof adminListAuditLogsQuerySchema>;

export const auditLogSchema = z
  .object({
    id: idSchema,
    actor: z
      .object({ id: idSchema, name: z.string().nullable(), role: roleSchema })
      .nullable()
      .meta({ description: 'null = system (cron).' }),
    action: z.string().meta({ description: 'AuditAction; show with auditActionLabel().' }),
    entity: z.string(),
    entityId: z.string(),
    before: z.unknown().nullable().meta({ description: 'Redacted JSON.' }),
    after: z.unknown().nullable().meta({ description: 'Redacted JSON.' }),
    ip: z.string().nullable(),
    userAgent: z.string().nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'AuditLog' });
export type AuditLog = z.infer<typeof auditLogSchema>;
