/**
 * Fake /admin/sms/* for the MSW handlers. No SMS is sent: a test SMS only adds a log row, and the
 * balance goes down by the cost.
 */
import {
  adminListSmsLogsQuerySchema,
  DEFAULT_SMS_COST,
  DEFAULT_SMS_LOW_BALANCE,
  paginatedResponse,
  SMS_RECHARGE_URL,
  SMS_TEST_MAX_PER_HOUR,
  checkSmsSettingsBodySchema,
  sendTestSmsBodySchema,
  smsApiKeyResponseSchema,
  smsCheckResultSchema,
  smsLogSchema,
  smsSettingsSchema,
  smsSummarySchema,
  updateSmsSettingsBodySchema,
  dataResponse,
  type SmsLog,
  type SmsPeriodStats,
  type SmsSettings,
} from '@/contracts';

import { fail, ok, page, validationError, type MockResult } from './bookings';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const uuid = (end: number) => `0193b3c4-0000-7000-8000-${String(end).padStart(12, '0')}`;

const settings: SmsSettings = {
  provider: 'BULKSMSBD',
  senderId: '8809600000000',
  apiKeySet: true,
  apiKeyHint: 'Ab12',
  costPerSms: DEFAULT_SMS_COST,
  lowBalance: DEFAULT_SMS_LOW_BALANCE,
  source: 'ADMIN',
  canStoreKey: true,
};
/** Made-up key (AGENTS.md hard rule 3); its last 4 match apiKeyHint. */
let apiKey = 'MockKey00000000000Ab12';
let balance = 9_965;
let nextId = 9_500;

/** Newest first; made-up numbers (AGENTS.md hard rule 3). */
const logs: SmsLog[] = [
  ['+8801300000201', 'OTP_REGISTER', 'SENT', 202, 1, true],
  ['+8801300000202', 'OTP_RESET_PASSWORD', 'SENT', 202, 3, false],
  ['+8801300000203', 'OTP_REGISTER', 'FAILED', 1032, 30, false],
  ['+8801300000204', 'OTP_REGISTER', 'SENT', 202, 50, true],
  ['+8801300000205', 'OTP_REGISTER', 'SENT', 202, 24 * 9, true],
].map(([phone, purpose, status, code, hoursAgo, verified], index) => {
  const at = Date.now() - Number(hoursAgo) * HOUR;
  return smsLogSchema.parse({
    id: uuid(9_000 + index),
    phone,
    purpose,
    status,
    providerCode: code,
    cost: status === 'SENT' ? DEFAULT_SMS_COST : 0,
    verifiedAt: verified ? new Date(at + 60_000).toISOString() : null,
    sentBy: null,
    createdAt: new Date(at).toISOString(),
  });
});

function stats(since: number): SmsPeriodStats {
  const rows = logs.filter((log) => Date.parse(log.createdAt) >= since);
  const sent = rows.filter((log) => log.status === 'SENT');
  return {
    sent: sent.length,
    failed: rows.length - sent.length,
    verified: rows.filter((log) => log.verifiedAt).length,
    cost: sent.reduce((sum, log) => sum + log.cost, 0),
  };
}

export const adminSmsSettings = (): MockResult =>
  ok(dataResponse(smsSettingsSchema), { data: settings });

export function updateAdminSmsSettings(input: unknown): MockResult {
  const body = updateSmsSettingsBodySchema.safeParse(input);
  if (!body.success) return validationError(body.error.issues);
  const { apiKey: newKey, ...rest } = body.data;
  Object.assign(settings, rest, { source: 'ADMIN' });
  if (body.data.senderId !== undefined) settings.senderId = body.data.senderId;
  if (newKey) {
    apiKey = newKey;
    Object.assign(settings, { apiKeySet: true, apiKeyHint: newKey.slice(-4) });
  }
  return ok(dataResponse(smsSettingsSchema), { data: settings });
}

export const adminSmsApiKey = (): MockResult =>
  ok(dataResponse(smsApiKeyResponseSchema), {
    data: { apiKey: settings.apiKeySet ? apiKey : null },
  });

/** A key that starts with "Bad" is refused, any other is taken. */
export function checkAdminSmsKey(input: unknown): MockResult {
  const body = checkSmsSettingsBodySchema.safeParse(input);
  if (!body.success) return validationError(body.error.issues);
  const key = body.data.apiKey ?? (settings.apiKeySet ? apiKey : null);
  if (!key) return fail(409, 'SMS_NOT_CONFIGURED', 'কোনো API key সংরক্ষিত নেই, আগে key দিন');
  const data = key.startsWith('Bad')
    ? { ok: false, balance: null, providerCode: 1003 }
    : { ok: true, balance, providerCode: 202 };
  return ok(dataResponse(smsCheckResultSchema), { data });
}

export function adminSmsSummary(): MockResult {
  const enabled = settings.provider === 'BULKSMSBD' && settings.apiKeySet;
  // Dhaka is UTC+6: today starts at the last Dhaka midnight.
  const today = Math.floor((Date.now() + 6 * HOUR) / DAY) * DAY - 6 * HOUR;
  return ok(dataResponse(smsSummarySchema), {
    data: {
      enabled,
      provider: settings.provider,
      senderId: settings.senderId,
      balance: enabled ? balance : null,
      balanceError: false,
      lowBalance: enabled && balance < settings.lowBalance,
      lowBalanceAt: settings.lowBalance,
      costPerSms: settings.costPerSms,
      rechargeUrl: SMS_RECHARGE_URL,
      today: stats(today),
      last7Days: stats(today - 6 * DAY),
      last30Days: stats(today - 29 * DAY),
    },
  });
}

export function adminSmsLogs(params: URLSearchParams): MockResult {
  const query = adminListSmsLogsQuerySchema.safeParse(Object.fromEntries(params));
  if (!query.success) return validationError(query.error.issues);
  const { status, purpose, phone } = query.data;
  const rows = logs.filter(
    (log) =>
      (!status || log.status === status) &&
      (!purpose || log.purpose === purpose) &&
      (!phone || log.phone === phone),
  );
  return ok(paginatedResponse(smsLogSchema), page(rows, query.data));
}

export function sendAdminTestSms(input: unknown, admin: { id: string; name: string }): MockResult {
  const body = sendTestSmsBodySchema.safeParse(input);
  if (!body.success) return validationError(body.error.issues);
  if (settings.provider === 'NONE') {
    return fail(409, 'SMS_NOT_CONFIGURED', 'SMS চালু নেই, আগে সেটিংস দিন');
  }
  const lastHour = logs.filter(
    (log) => log.purpose === 'TEST' && Date.parse(log.createdAt) > Date.now() - HOUR,
  );
  if (lastHour.length >= SMS_TEST_MAX_PER_HOUR) {
    return fail(429, 'RATE_LIMITED', 'এক ঘণ্টায় অনেক টেস্ট SMS হয়েছে, পরে চেষ্টা করুন');
  }
  nextId += 1;
  const log = smsLogSchema.parse({
    id: uuid(nextId),
    phone: body.data.phone,
    purpose: 'TEST',
    status: 'SENT',
    providerCode: 202,
    cost: settings.costPerSms,
    verifiedAt: null,
    sentBy: admin,
    createdAt: new Date().toISOString(),
  });
  logs.unshift(log);
  balance = Math.max(0, balance - settings.costPerSms);
  return ok(dataResponse(smsLogSchema.nullable()), { data: log }, 201);
}
