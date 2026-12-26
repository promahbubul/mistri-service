/**
 * Sign-up guard and support contact. It keeps SMS cost down and fake or repeat accounts out:
 * a phone, a device (`X-Device-Id` header from the apps) or an IP can be blocked from asking
 * for OTPs and opening accounts. Signing in is never blocked by it.
 *
 * NOT checked here (apps/api must do it in the service):
 * - settings live in `app_settings` under `ACCESS_SETTINGS_KEY` (contact details under
 *   `CONTACT_SETTINGS_KEY`); without a row the defaults apply.
 * - POST /auth/otp and /auth/register answer 403 ACCESS_BLOCKED while an active BLOCK matches the
 *   phone, the device or the IP, unless an ALLOW matches any of them (then no limit applies
 *   either). Each refusal adds one to the block's `hits`.
 * - automatic blocks (REGISTER only):
 *   - a device that already opened `maxAccountsPerDevice` accounts: blocked with no end
 *     (TOO_MANY_ACCOUNTS); an admin lifts it.
 *   - a device asking for more than `maxOtpPerDevicePerDay` sign-up codes in 24 hours: blocked
 *     for ACCESS_AUTO_BLOCK_HOURS (TOO_MANY_OTP_DEVICE).
 *   - an IP asking for more than `maxOtpPerIpPerDay` sign-up codes in 24 hours: blocked for
 *     ACCESS_AUTO_BLOCK_HOURS (TOO_MANY_OTP_IP). Never with no end: mobile networks put many
 *     people behind one IP.
 * - accounts an admin opens (POST /admin/users) skip every limit.
 * - creating and removing a block writes audit_logs ACCESS_BLOCK_CREATED / ACCESS_BLOCK_REMOVED;
 *   automatic blocks have no actor.
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema, paginationQuerySchema } from './common.ts';

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── Settings: app_settings key `access` ─────────────────────────────────

export const ACCESS_SETTINGS_KEY = 'access';
export const ACCESS_AUTO_BLOCK_HOURS = 24;
export const DEFAULT_MAX_ACCOUNTS_PER_DEVICE = 2;
export const DEFAULT_MAX_OTP_PER_DEVICE_PER_DAY = 5;
export const DEFAULT_MAX_OTP_PER_IP_PER_DAY = 10;

/** The header the apps send with a stable id of the phone or browser. */
export const DEVICE_ID_HEADER = 'X-Device-Id';
export const deviceIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,128}$/, 'সঠিক ডিভাইস আইডি নয়');

export const accessSettingsSchema = z
  .object({
    supportPhone: bdPhoneSchema.nullable().meta({
      description: 'Shown when a limit is reached ("call us"). Null: no number is shown.',
    }),
    maxAccountsPerDevice: z.number().int().min(1).max(20),
    maxOtpPerDevicePerDay: z.number().int().min(1).max(100),
    maxOtpPerIpPerDay: z.number().int().min(1).max(1000),
  })
  .meta({ id: 'AccessSettings' });
export type AccessSettings = z.infer<typeof accessSettingsSchema>;

export const DEFAULT_ACCESS_SETTINGS: AccessSettings = {
  supportPhone: null,
  maxAccountsPerDevice: DEFAULT_MAX_ACCOUNTS_PER_DEVICE,
  maxOtpPerDevicePerDay: DEFAULT_MAX_OTP_PER_DEVICE_PER_DAY,
  maxOtpPerIpPerDay: DEFAULT_MAX_OTP_PER_IP_PER_DAY,
};

// ── Settings: app_settings key `contact` ────────────────────────────────
// How people reach the office, edited by an admin and shown on the contact page and in the apps.
// Every field is optional: null hides that line. Saving writes audit_logs SETTING_UPDATED.

export const CONTACT_SETTINGS_KEY = 'contact';
export const CONTACT_EMAIL_MAX_LENGTH = 254;
export const CONTACT_ADDRESS_MAX_LENGTH = 300;
export const CONTACT_HOURS_MAX_LENGTH = 100;

export const contactSettingsSchema = z
  .object({
    phone: bdPhoneSchema.nullable().meta({
      description: 'Support line. Null: the sign-up guard number (access settings) is used.',
    }),
    whatsapp: bdPhoneSchema.nullable(),
    email: z
      .email('সঠিক ইমেইল দিন')
      .max(CONTACT_EMAIL_MAX_LENGTH)
      .nullable()
      .meta({ example: 'support@example.com' }),
    address: z.string().trim().min(1).max(CONTACT_ADDRESS_MAX_LENGTH).nullable(),
    hours: z
      .string()
      .trim()
      .min(1)
      .max(CONTACT_HOURS_MAX_LENGTH)
      .nullable()
      .meta({ example: 'প্রতিদিন সকাল ৯টা থেকে রাত ৯টা' }),
  })
  .meta({ id: 'ContactSettings' });
export type ContactSettings = z.infer<typeof contactSettingsSchema>;

export const DEFAULT_CONTACT_SETTINGS: ContactSettings = {
  phone: null,
  whatsapp: null,
  email: null,
  address: null,
  hours: null,
};

// ── GET /support-contact (public) ───────────────────────────────────────
// `phone` is the contact phone, else the access settings' supportPhone.

export const supportContactSchema = z
  .object({
    phone: z.string().nullable().meta({ example: '+8801712345678' }),
    whatsapp: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    hours: z.string().nullable(),
  })
  .meta({ id: 'SupportContact' });
export type SupportContact = z.infer<typeof supportContactSchema>;

// ── Blocks: /admin/access-blocks ────────────────────────────────────────

export const ACCESS_BLOCK_KINDS = ['PHONE', 'DEVICE', 'IP'] as const;
export type AccessBlockKind = (typeof ACCESS_BLOCK_KINDS)[number];
export const accessBlockKindSchema = z.enum(ACCESS_BLOCK_KINDS).meta({ id: 'AccessBlockKind' });
export const ACCESS_BLOCK_KIND_LABELS: Record<AccessBlockKind, string> = {
  PHONE: 'ফোন নম্বর',
  DEVICE: 'ডিভাইস',
  IP: 'IP',
};

/** BLOCK keeps it out; ALLOW lets a device or IP past the automatic limits (an office, a shop). */
export const ACCESS_BLOCK_EFFECTS = ['BLOCK', 'ALLOW'] as const;
export type AccessBlockEffect = (typeof ACCESS_BLOCK_EFFECTS)[number];
export const accessBlockEffectSchema = z
  .enum(ACCESS_BLOCK_EFFECTS)
  .meta({ id: 'AccessBlockEffect' });
export const ACCESS_BLOCK_EFFECT_LABELS: Record<AccessBlockEffect, string> = {
  BLOCK: 'ব্লক',
  ALLOW: 'ছাড়',
};

export const ACCESS_BLOCK_REASONS = [
  'TOO_MANY_ACCOUNTS',
  'TOO_MANY_OTP_DEVICE',
  'TOO_MANY_OTP_IP',
  'MANUAL',
] as const;
export type AccessBlockReason = (typeof ACCESS_BLOCK_REASONS)[number];
export const accessBlockReasonSchema = z
  .enum(ACCESS_BLOCK_REASONS)
  .meta({ id: 'AccessBlockReason' });
export const ACCESS_BLOCK_REASON_LABELS: Record<AccessBlockReason, string> = {
  TOO_MANY_ACCOUNTS: 'এক ডিভাইসে অনেক অ্যাকাউন্ট',
  TOO_MANY_OTP_DEVICE: 'এক ডিভাইস থেকে অনেক OTP',
  TOO_MANY_OTP_IP: 'এক IP থেকে অনেক OTP',
  MANUAL: 'অ্যাডমিন দিয়েছেন',
};

export const accessBlockSchema = z
  .object({
    id: idSchema,
    kind: accessBlockKindSchema,
    value: z.string(),
    effect: accessBlockEffectSchema,
    reason: accessBlockReasonSchema,
    note: z.string().nullable(),
    hits: z.number().int().nonnegative().meta({ description: 'Requests refused by this block.' }),
    expiresAt: timestampSchema.nullable().meta({ description: 'Null: until an admin lifts it.' }),
    active: z.boolean(),
    createdBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'AccessBlock' });
export type AccessBlock = z.infer<typeof accessBlockSchema>;

export const adminListAccessBlocksQuerySchema = paginationQuerySchema
  .extend({
    kind: accessBlockKindSchema.optional(),
    effect: accessBlockEffectSchema.optional(),
    q: z.string().trim().min(1).max(128).optional().meta({ description: 'Part of the value.' }),
  })
  .meta({ id: 'AdminListAccessBlocksQuery' });
export type AdminListAccessBlocksQuery = z.output<typeof adminListAccessBlocksQuerySchema>;

const ipSchema = z.union([z.ipv4(), z.ipv6()], { error: 'সঠিক IP দিন' });

/** A block or an allow for one value. The same kind and value again replaces the old one. */
export const createAccessBlockBodySchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('PHONE'), value: bdPhoneSchema }),
    z.object({ kind: z.literal('DEVICE'), value: deviceIdSchema }),
    z.object({ kind: z.literal('IP'), value: ipSchema }),
  ])
  .and(
    z.object({
      effect: accessBlockEffectSchema,
      note: z.string().trim().max(200).nullish(),
      hours: z
        .number()
        .int()
        .min(1)
        .max(24 * 365)
        .nullish()
        .meta({ description: 'How long it lasts; left out or null: until removed.' }),
    }),
  )
  .meta({ id: 'CreateAccessBlockBody' });
export type CreateAccessBlockBody = z.infer<typeof createAccessBlockBodySchema>;
