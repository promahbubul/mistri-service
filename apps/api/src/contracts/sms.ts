/**
 * SMS admin contract (decision 0009, admin SMS page). The admin sets the provider, its
 * credentials and the cost per SMS; sees the balance, counts and a log of every SMS sent.
 *
 * NOT checked here (apps/api must do it in the service):
 * - settings live in `app_settings` under `SMS_SETTINGS_KEY`; the API key is AES-256-GCM
 *   encrypted, never returned (only `apiKeyHint`, its last 4 characters), never in audit_logs.
 *   Without a stored row the env values (SMS_PROVIDER, SMS_API_KEY, SMS_SENDER_ID) apply.
 * - PUT /admin/sms/settings: BULKSMSBD needs a sender ID and a key (a new one, or the stored
 *   one when `apiKey` is left out), else 400. Writes audit_logs SETTING_UPDATED (entityId "sms").
 * - every SMS writes one `sms_logs` row (SENT or FAILED with the gateway code); the text itself
 *   (it may hold an OTP) is never stored. A right OTP marks its log row `verifiedAt`.
 * - costPerSms / lowBalance left out of the PUT body: keep the stored values (defaults at first).
 * - GET /admin/sms/settings/api-key: the full stored key for the admin, `Cache-Control: no-store`,
 *   audit_logs SMS_KEY_VIEWED (without the key). `apiKey` null when none is stored.
 * - POST /admin/sms/settings/check: reads the balance with the typed key (or the stored one when
 *   left out). The key is never logged; a refused key is `{ ok: false }`, not an error. The
 *   sender ID can only be checked by a test SMS.
 * - POST /admin/sms/test: at most SMS_TEST_MAX_PER_HOUR per hour (429 RATE_LIMITED), audit
 *   SMS_TEST_SENT. 409 SMS_NOT_CONFIGURED when SMS is off.
 * - summary periods are Asia/Dhaka: today, the last 7 and the last 30 days (today included).
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema, paginationQuerySchema, poishaSchema } from './common.ts';

export const SMS_PROVIDERS = ['NONE', 'BULKSMSBD'] as const;
export type SmsProvider = (typeof SMS_PROVIDERS)[number];
export const smsProviderSchema = z.enum(SMS_PROVIDERS).meta({ id: 'SmsProvider' });

export const SMS_PURPOSES = ['OTP_REGISTER', 'OTP_RESET_PASSWORD', 'TEST'] as const;
export type SmsPurpose = (typeof SMS_PURPOSES)[number];
export const smsPurposeSchema = z.enum(SMS_PURPOSES).meta({ id: 'SmsPurpose' });

export const SMS_STATUSES = ['SENT', 'FAILED'] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];
export const smsStatusSchema = z.enum(SMS_STATUSES).meta({ id: 'SmsStatus' });

export const SMS_PROVIDER_LABELS: Record<SmsProvider, string> = {
  NONE: 'বন্ধ (ডিফল্ট OTP)',
  BULKSMSBD: 'BulkSMSBD',
};
export const SMS_PURPOSE_LABELS: Record<SmsPurpose, string> = {
  OTP_REGISTER: 'নিবন্ধনের OTP',
  OTP_RESET_PASSWORD: 'পাসওয়ার্ড রিসেটের OTP',
  TEST: 'টেস্ট SMS',
};
export const SMS_STATUS_LABELS: Record<SmsStatus, string> = {
  SENT: 'পাঠানো হয়েছে',
  FAILED: 'ব্যর্থ',
};

export const SMS_SETTINGS_KEY = 'sms';
/** BulkSMSBD non-masking rate, ৳0.35 per SMS. */
export const DEFAULT_SMS_COST = 35;
/** Warn below ৳50. */
export const DEFAULT_SMS_LOW_BALANCE = 5_000;
export const SMS_TEST_MAX_PER_HOUR = 10;
/** BulkSMSBD → Payment → Buy SMS → bKash. Recharge is only possible on their site. */
export const SMS_RECHARGE_URL = 'https://bulksmsbd.net/bkash/newindex';

/** Where the settings in use come from. */
export const SMS_SETTINGS_SOURCES = ['ADMIN', 'ENV'] as const;
export type SmsSettingsSource = (typeof SMS_SETTINGS_SOURCES)[number];

export const smsSettingsSchema = z
  .object({
    provider: smsProviderSchema,
    senderId: z.string().nullable(),
    apiKeySet: z.boolean(),
    /** Last 4 characters of the key, to tell keys apart. */
    apiKeyHint: z.string().nullable(),
    costPerSms: poishaSchema,
    lowBalance: poishaSchema,
    source: z.enum(SMS_SETTINGS_SOURCES),
    /** False when the server has no encryption key: a new API key cannot be saved. */
    canStoreKey: z.boolean(),
  })
  .meta({ id: 'SmsSettings' });
export type SmsSettings = z.infer<typeof smsSettingsSchema>;

export const updateSmsSettingsBodySchema = z
  .object({
    provider: smsProviderSchema,
    senderId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9 ]{3,20}$/, 'সঠিক Sender ID দিন')
      .nullable()
      .optional(),
    /** Left out: keep the stored key. */
    apiKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{10,100}$/, 'সঠিক API key দিন')
      .optional(),
    /** Left out: keep the stored value. */
    costPerSms: poishaSchema.max(1_000, 'খরচ অনেক বেশি').optional(),
    /** Left out: keep the stored value. */
    lowBalance: poishaSchema.max(10_000_000, 'পরিমাণ অনেক বেশি').optional(),
  })
  .meta({ id: 'UpdateSmsSettingsBody' });
export type UpdateSmsSettingsBody = z.infer<typeof updateSmsSettingsBodySchema>;

/** GET /admin/sms/settings/api-key */
export const smsApiKeyResponseSchema = z
  .object({ apiKey: z.string().nullable() })
  .meta({ id: 'SmsApiKey' });
export type SmsApiKeyResponse = z.infer<typeof smsApiKeyResponseSchema>;

/** POST /admin/sms/settings/check. Left out: check the stored key. */
export const checkSmsSettingsBodySchema = z
  .object({
    apiKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{10,100}$/, 'সঠিক API key দিন')
      .optional(),
  })
  .meta({ id: 'CheckSmsSettingsBody' });
export type CheckSmsSettingsBody = z.infer<typeof checkSmsSettingsBodySchema>;

export const smsCheckResultSchema = z
  .object({
    /** The gateway took the key. */
    ok: z.boolean(),
    /** The balance when `ok`, else null. */
    balance: poishaSchema.nullable(),
    /** The gateway's code when it refused, null when it did not answer. */
    providerCode: z.number().int().nullable(),
  })
  .meta({ id: 'SmsCheckResult' });
export type SmsCheckResult = z.infer<typeof smsCheckResultSchema>;

const countSchema = z.number().int().nonnegative();

export const smsPeriodStatsSchema = z
  .object({
    sent: countSchema,
    failed: countSchema,
    /** OTPs that were typed in correctly. */
    verified: countSchema,
    cost: poishaSchema,
  })
  .meta({ id: 'SmsPeriodStats' });
export type SmsPeriodStats = z.infer<typeof smsPeriodStatsSchema>;

export const smsSummarySchema = z
  .object({
    enabled: z.boolean(),
    provider: smsProviderSchema,
    senderId: z.string().nullable(),
    /** Null when SMS is off or the gateway did not answer (`balanceError`). */
    balance: poishaSchema.nullable(),
    balanceError: z.boolean(),
    lowBalance: z.boolean(),
    lowBalanceAt: poishaSchema,
    costPerSms: poishaSchema,
    rechargeUrl: z.url(),
    today: smsPeriodStatsSchema,
    last7Days: smsPeriodStatsSchema,
    last30Days: smsPeriodStatsSchema,
  })
  .meta({ id: 'SmsSummary' });
export type SmsSummary = z.infer<typeof smsSummarySchema>;

export const smsLogSchema = z
  .object({
    id: idSchema,
    phone: z.string(),
    purpose: smsPurposeSchema,
    status: smsStatusSchema,
    /** The gateway's response code (202 = accepted), null when it did not answer. */
    providerCode: z.number().int().nullable(),
    cost: poishaSchema,
    verifiedAt: z.iso.datetime().nullable(),
    /** The admin who sent a TEST SMS. */
    sentBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'SmsLog' });
export type SmsLog = z.infer<typeof smsLogSchema>;

export const adminListSmsLogsQuerySchema = paginationQuerySchema
  .extend({
    status: smsStatusSchema.optional(),
    purpose: smsPurposeSchema.optional(),
    phone: bdPhoneSchema.optional(),
  })
  .meta({ id: 'AdminListSmsLogsQuery' });
export type AdminListSmsLogsQuery = z.infer<typeof adminListSmsLogsQuerySchema>;

export const sendTestSmsBodySchema = z
  .object({ phone: bdPhoneSchema })
  .meta({ id: 'SendTestSmsBody' });
export type SendTestSmsBody = z.infer<typeof sendTestSmsBodySchema>;

/** Bangla `error.message` for the SMS admin errors. */
export const SMS_ERROR_MESSAGES = {
  SMS_NOT_CONFIGURED: 'SMS চালু নেই, আগে সেটিংস দিন',
  SMS_KEY_STORAGE_OFF: 'সার্ভারে এনক্রিপশন কী নেই, API key সংরক্ষণ করা যাচ্ছে না',
  SMS_NO_KEY: 'কোনো API key সংরক্ষিত নেই, আগে key দিন',
  SMS_TEST_LIMIT: 'এক ঘণ্টায় অনেক টেস্ট SMS হয়েছে, পরে চেষ্টা করুন',
} as const;

/** "+8801712345678" → "+880171****678" for lists. */
export function maskPhone(phone: string): string {
  return phone.length < 10 ? phone : `${phone.slice(0, 7)}****${phone.slice(-3)}`;
}
