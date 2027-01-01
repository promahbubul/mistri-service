/**
 * Messages from the public contact form on the website. Anyone can send one without logging in;
 * staff read them in the admin panel and mark them read, then done.
 *
 * NOT checked here (apps/api must do it):
 * - POST /contact-messages needs no login and is rate limited per IP (429 RATE_LIMITED).
 * - /admin/contact-messages is for staff (ADMIN and MANAGER). A status change writes audit_logs
 *   CONTACT_MESSAGE_UPDATED; DONE records who handled it and when, moving back clears both.
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema, paginationQuerySchema, type ApiErrorCode } from './common.ts';
import { toBanglaDigits } from './format.ts';

export const CONTACT_NAME_MAX_LENGTH = 100;
export const CONTACT_AREA_MAX_LENGTH = 100;
export const CONTACT_MESSAGE_MIN_LENGTH = 10;
export const CONTACT_MESSAGE_MAX_LENGTH = 2000;

export const CONTACT_TOPICS = [
  'WORKER_SERVICE',
  'PRODUCT',
  'SHOP_PARTNER',
  'ACCOUNT_SUPPORT',
  'FEEDBACK',
] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export const contactTopicSchema = z.enum(CONTACT_TOPICS).meta({ id: 'ContactTopic' });

export const CONTACT_TOPIC_LABELS: Record<ContactTopic, string> = {
  WORKER_SERVICE: 'মিস্ত্রী ও নির্মাণসেবা',
  PRODUCT: 'পণ্য ও কেনাকাটা',
  SHOP_PARTNER: 'দোকানদার ও ব্যবসায়িক সহযোগিতা',
  ACCOUNT_SUPPORT: 'অ্যাকাউন্ট ও প্রযুক্তিগত সহায়তা',
  FEEDBACK: 'অভিযোগ, পরামর্শ ও অংশীদারিত্ব',
};

export const CONTACT_MESSAGE_STATUSES = ['NEW', 'READ', 'DONE'] as const;
export type ContactMessageStatus = (typeof CONTACT_MESSAGE_STATUSES)[number];
export const contactMessageStatusSchema = z
  .enum(CONTACT_MESSAGE_STATUSES)
  .meta({ id: 'ContactMessageStatus' });

export const CONTACT_MESSAGE_STATUS_LABELS: Record<ContactMessageStatus, string> = {
  NEW: 'নতুন',
  READ: 'দেখা হয়েছে',
  DONE: 'সমাধান হয়েছে',
};

const timestampSchema = z.iso.datetime();

// ── POST /contact-messages ──────────────────────────────────────────────

export const createContactMessageBodySchema = z
  .object({
    name: z.string().trim().min(1, 'আপনার নাম লিখুন').max(CONTACT_NAME_MAX_LENGTH, 'নাম অনেক লম্বা'),
    phone: bdPhoneSchema,
    area: z
      .string()
      .trim()
      .min(1, 'জেলা বা উপজেলা লিখুন')
      .max(CONTACT_AREA_MAX_LENGTH, 'লেখাটা অনেক লম্বা')
      .meta({ example: 'ফুলবাড়ীয়া, ময়মনসিংহ' }),
    topic: contactTopicSchema,
    message: z
      .string()
      .trim()
      .min(
        CONTACT_MESSAGE_MIN_LENGTH,
        `বার্তা অন্তত ${toBanglaDigits(CONTACT_MESSAGE_MIN_LENGTH)} অক্ষরের লিখুন`,
      )
      .max(CONTACT_MESSAGE_MAX_LENGTH, 'বার্তা অনেক লম্বা'),
  })
  .strict()
  .meta({ id: 'CreateContactMessageBody' });
export type CreateContactMessageBody = z.input<typeof createContactMessageBodySchema>;
export type CreateContactMessageData = z.output<typeof createContactMessageBodySchema>;

/** What the sender gets back: no message text, nothing about other messages. */
export const contactMessageReceiptSchema = z
  .object({ id: idSchema, createdAt: timestampSchema })
  .meta({ id: 'ContactMessageReceipt' });
export type ContactMessageReceipt = z.infer<typeof contactMessageReceiptSchema>;

// ── /admin/contact-messages ─────────────────────────────────────────────

export const contactMessageSchema = z
  .object({
    id: idSchema,
    name: z.string(),
    phone: z.string().meta({ description: 'E.164.' }),
    area: z.string(),
    topic: contactTopicSchema,
    message: z.string(),
    status: contactMessageStatusSchema,
    handledBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
    handledAt: timestampSchema.nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'ContactMessage' });
export type ContactMessage = z.infer<typeof contactMessageSchema>;

export const adminListContactMessagesQuerySchema = paginationQuerySchema
  .extend({
    status: contactMessageStatusSchema.optional(),
    topic: contactTopicSchema.optional(),
  })
  .meta({ id: 'AdminListContactMessagesQuery' });
export type AdminListContactMessagesQuery = z.output<typeof adminListContactMessagesQuerySchema>;

export const updateContactMessageBodySchema = z
  .object({ status: contactMessageStatusSchema })
  .strict()
  .meta({ id: 'UpdateContactMessageBody' });
export type UpdateContactMessageBody = z.input<typeof updateContactMessageBodySchema>;

export const CONTACT_MESSAGE_ERROR_MESSAGES = {
  CONTACT_MESSAGE_NOT_FOUND: 'বার্তাটি পাওয়া যায়নি',
} as const satisfies Partial<Record<ApiErrorCode, string>>;
