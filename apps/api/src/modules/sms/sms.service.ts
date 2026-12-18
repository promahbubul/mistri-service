import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  DEFAULT_SMS_COST,
  DEFAULT_SMS_LOW_BALANCE,
  SMS_ERROR_MESSAGES,
  SMS_RECHARGE_URL,
  SMS_SETTINGS_KEY,
  SMS_TEST_MAX_PER_HOUR,
  dhakaDateOf,
  dhakaDayRangeToUtc,
  idSchema,
  maskPhone,
  poishaSchema,
  smsProviderSchema,
  type AdminListSmsLogsQuery,
  type CheckSmsSettingsBody,
  type SmsApiKeyResponse,
  type SmsCheckResult,
  type SmsLog,
  type SmsPeriodStats,
  type SmsProvider,
  type SmsPurpose,
  type SmsSettings,
  type SmsSettingsSource,
  type SmsSummary,
  type UpdateSmsSettingsBody,
} from '../../contracts/index.ts';
import type { Logger } from 'pino';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import type { SecretBox } from '../../lib/secret-box.ts';
import {
  SmsError,
  createBulkSmsBd,
  getBulkSmsBdBalance,
  type BulkSmsBdConfig,
  type SmsSender,
} from '../../lib/sms.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

export interface SmsServiceDeps {
  prisma: PrismaClient;
  logger: Logger;
  /** SMS_PROVIDER / SMS_API_KEY / SMS_SENDER_ID, used while the admin has saved nothing. */
  envConfig?: BulkSmsBdConfig | null;
  /** Seals the API key the admin saves; without it a new key cannot be saved. */
  secrets?: SecretBox | null;
  /** Tests: a fixed sender (null = SMS off). Left out: the configured gateway. */
  sender?: SmsSender | null;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

/** What `app_settings.sms` holds. The key is sealed; only its last 4 characters are plain. */
const storedSchema = z.object({
  provider: smsProviderSchema,
  senderId: z.string().nullable(),
  apiKeySealed: z.string().nullable(),
  apiKeyHint: z.string().nullable(),
  costPerSms: poishaSchema,
  lowBalance: poishaSchema,
});
type Stored = z.infer<typeof storedSchema>;

interface Active {
  provider: SmsProvider;
  senderId: string | null;
  apiKeySet: boolean;
  apiKeyHint: string | null;
  costPerSms: number;
  lowBalance: number;
  source: SmsSettingsSource;
  config: BulkSmsBdConfig | null;
}

const DAY_MS = 24 * 60 * 60_000;
const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

const notConfigured = () =>
  new AppError(409, 'SMS_NOT_CONFIGURED', SMS_ERROR_MESSAGES.SMS_NOT_CONFIGURED);
const smsFailed = () =>
  new AppError(502, 'SMS_SEND_FAILED', 'SMS পাঠানো যায়নি, একটু পরে আবার চেষ্টা করুন');
const missing = (field: 'senderId' | 'apiKey', message: string) =>
  new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [{ path: `body.${field}`, message }]);

const smsLogInclude = {
  sentBy: { select: { id: true, name: true } },
} satisfies Prisma.SmsLogInclude;
type SmsLogRow = Prisma.SmsLogGetPayload<{ include: typeof smsLogInclude }>;

function toSmsLog(row: SmsLogRow): SmsLog {
  return {
    id: row.id,
    phone: row.phone,
    purpose: row.purpose,
    status: row.status,
    providerCode: row.providerCode,
    cost: row.cost,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    sentBy: row.sentBy,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * The SMS gateway as the admin set it (app_settings), else as the env set it; and the log of
 * every SMS (sms_logs). The OTP flow and the admin SMS page both go through here.
 */
export function createSmsService({
  prisma,
  logger,
  envConfig = null,
  secrets = null,
  sender: fixedSender,
  fetchImpl = fetch,
  now = () => new Date(),
}: SmsServiceDeps) {
  async function loadStored(): Promise<Stored | null> {
    const row = await prisma.appSetting.findUnique({ where: { key: SMS_SETTINGS_KEY } });
    if (!row) return null;
    const parsed = storedSchema.safeParse(row.value);
    if (!parsed.success) logger.error('app_settings.sms is not valid: SMS is off');
    return parsed.success ? parsed.data : emptyStored();
  }

  function emptyStored(): Stored {
    return {
      provider: 'NONE',
      senderId: null,
      apiKeySealed: null,
      apiKeyHint: null,
      costPerSms: DEFAULT_SMS_COST,
      lowBalance: DEFAULT_SMS_LOW_BALANCE,
    };
  }

  function unseal(sealed: string): string | null {
    if (!secrets) {
      logger.error('A stored SMS key cannot be read without NID_ENCRYPTION_KEY: SMS is off');
      return null;
    }
    try {
      return secrets.decrypt(sealed);
    } catch {
      logger.error('The stored SMS key could not be decrypted: SMS is off');
      return null;
    }
  }

  async function active(): Promise<Active> {
    const stored = await loadStored();
    if (!stored) {
      return {
        provider: envConfig ? 'BULKSMSBD' : 'NONE',
        senderId: envConfig?.senderId ?? null,
        apiKeySet: envConfig !== null,
        apiKeyHint: envConfig ? envConfig.apiKey.slice(-4) : null,
        costPerSms: DEFAULT_SMS_COST,
        lowBalance: DEFAULT_SMS_LOW_BALANCE,
        source: 'ENV',
        config: envConfig,
      };
    }
    const apiKey =
      stored.provider === 'BULKSMSBD' && stored.apiKeySealed ? unseal(stored.apiKeySealed) : null;
    return {
      provider: stored.provider,
      senderId: stored.senderId,
      apiKeySet: stored.apiKeySealed !== null,
      apiKeyHint: stored.apiKeyHint,
      costPerSms: stored.costPerSms,
      lowBalance: stored.lowBalance,
      source: 'ADMIN',
      config: apiKey && stored.senderId ? { apiKey, senderId: stored.senderId } : null,
    };
  }

  /** The key in use: the admin's (unsealed) or, with nothing saved, the env's. */
  async function storedApiKey(): Promise<string | null> {
    const stored = await loadStored();
    if (!stored) return envConfig?.apiKey ?? null;
    return stored.apiKeySealed ? unseal(stored.apiKeySealed) : null;
  }

  async function currentSender(settings?: Active): Promise<SmsSender | null> {
    if (fixedSender !== undefined) return fixedSender;
    const { config } = settings ?? (await active());
    return config ? createBulkSmsBd(config, logger, fetchImpl) : null;
  }

  /** A failed log write must not fail the request: the SMS already went (or did not). */
  async function writeLog(data: Prisma.SmsLogUncheckedCreateInput) {
    try {
      return await prisma.smsLog.create({ data, include: smsLogInclude });
    } catch (err) {
      logger.error({ err }, 'Could not write sms_logs');
      return null;
    }
  }

  /** Sends one SMS and logs it. Throws 409 when SMS is off, and the gateway's error on failure. */
  async function send(phone: string, text: string, purpose: SmsPurpose, sentById?: string) {
    const settings = await active();
    const sender = await currentSender(settings);
    if (!sender) throw notConfigured();
    try {
      await sender.send(phone, text);
    } catch (err) {
      await writeLog({
        phone,
        purpose,
        status: 'FAILED',
        providerCode: err instanceof SmsError ? err.code : null,
        sentById,
      });
      throw err;
    }
    return writeLog({
      phone,
      purpose,
      status: 'SENT',
      providerCode: 202,
      cost: settings.costPerSms,
      sentById,
    });
  }

  async function periodStats(since: Date): Promise<SmsPeriodStats> {
    const where = { createdAt: { gte: since } };
    const [byStatus, verified] = await Promise.all([
      prisma.smsLog.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
        _sum: { cost: true },
      }),
      prisma.smsLog.count({ where: { ...where, verifiedAt: { not: null } } }),
    ]);
    const of = (status: 'SENT' | 'FAILED') => byStatus.find((row) => row.status === status);
    return {
      sent: of('SENT')?._count._all ?? 0,
      failed: of('FAILED')?._count._all ?? 0,
      verified,
      cost: of('SENT')?._sum.cost ?? 0,
    };
  }

  function toSettings(settings: Active): SmsSettings {
    return {
      provider: settings.provider,
      senderId: settings.senderId,
      apiKeySet: settings.apiKeySet,
      apiKeyHint: settings.apiKeyHint,
      costPerSms: settings.costPerSms,
      lowBalance: settings.lowBalance,
      source: settings.source,
      canStoreKey: secrets !== null,
    };
  }

  return {
    /** True when an OTP goes by SMS; false keeps decision 0007's default OTP. */
    async isOn(): Promise<boolean> {
      return (await currentSender()) !== null;
    },

    send,

    /** A right OTP: mark the newest SENT log of that phone and purpose. */
    async markVerified(phone: string, purpose: SmsPurpose): Promise<void> {
      const row = await prisma.smsLog.findFirst({
        where: { phone, purpose, status: 'SENT', verifiedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (row) await prisma.smsLog.update({ where: { id: row.id }, data: { verifiedAt: now() } });
    },

    /** GET /admin/sms/settings */
    async getSettings(): Promise<SmsSettings> {
      return toSettings(await active());
    },

    /** PUT /admin/sms/settings (audit logged). A left-out key keeps the stored one. */
    async updateSettings(
      adminId: string,
      body: UpdateSmsSettingsBody,
      meta: RequestMeta,
    ): Promise<SmsSettings> {
      const before = (await loadStored()) ?? emptyStored();
      const next: Stored = {
        provider: body.provider,
        senderId: body.senderId === undefined ? before.senderId : body.senderId,
        apiKeySealed: before.apiKeySealed,
        apiKeyHint: before.apiKeyHint,
        costPerSms: body.costPerSms ?? before.costPerSms,
        lowBalance: body.lowBalance ?? before.lowBalance,
      };
      if (body.apiKey) {
        if (!secrets) {
          throw new AppError(503, 'INTERNAL_ERROR', SMS_ERROR_MESSAGES.SMS_KEY_STORAGE_OFF);
        }
        next.apiKeySealed = secrets.encrypt(body.apiKey);
        next.apiKeyHint = body.apiKey.slice(-4);
      }
      if (next.provider === 'BULKSMSBD') {
        if (!next.senderId) throw missing('senderId', 'Sender ID দিন');
        if (!next.apiKeySealed) throw missing('apiKey', 'API key দিন');
      }
      // The audit row never holds the key, only which key (its last 4) is in use.
      const view = ({ apiKeySealed: _sealed, ...rest }: Stored) => rest;
      await prisma.$transaction(async (tx) => {
        await tx.appSetting.upsert({
          where: { key: SMS_SETTINGS_KEY },
          create: { key: SMS_SETTINGS_KEY, value: next, updatedById: adminId },
          update: { value: next, updatedById: adminId },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'SETTING_UPDATED',
            entity: 'AppSetting',
            entityId: SMS_SETTINGS_KEY,
            before: view(before),
            after: view(next),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return toSettings(await active());
    },

    /** GET /admin/sms/settings/api-key (audit logged, never the key itself). */
    async viewApiKey(adminId: string, meta: RequestMeta): Promise<SmsApiKeyResponse> {
      const apiKey = await storedApiKey();
      if (apiKey) {
        await prisma.auditLog.create({
          data: {
            actorId: adminId,
            action: 'SMS_KEY_VIEWED',
            entity: 'AppSetting',
            entityId: SMS_SETTINGS_KEY,
            after: { apiKeyHint: apiKey.slice(-4) },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      }
      return { apiKey };
    },

    /** POST /admin/sms/settings/check: does the gateway take this key (or the stored one)? */
    async checkSettings(body: CheckSmsSettingsBody): Promise<SmsCheckResult> {
      const apiKey = body.apiKey ?? (await storedApiKey());
      if (!apiKey) throw new AppError(409, 'SMS_NOT_CONFIGURED', SMS_ERROR_MESSAGES.SMS_NO_KEY);
      try {
        const balance = await getBulkSmsBdBalance({ apiKey }, fetchImpl);
        return { ok: true, balance, providerCode: 202 };
      } catch (err) {
        const providerCode = err instanceof SmsError ? err.code : null;
        logger.warn({ smsCode: providerCode }, 'SMS key check failed');
        return { ok: false, balance: null, providerCode };
      }
    },

    /** GET /admin/sms/summary: balance from the gateway, counts from sms_logs. */
    async summary(): Promise<SmsSummary> {
      const settings = await active();
      const at = now();
      const today = dhakaDateOf(at);
      const dayStart = dhakaDayRangeToUtc(today, today).start;
      const [balance, todayStats, last7Days, last30Days] = await Promise.all([
        settings.config
          ? getBulkSmsBdBalance(settings.config, fetchImpl).catch((err: unknown) => {
              logger.warn(
                { smsCode: err instanceof SmsError ? err.code : null },
                'SMS balance not read',
              );
              return undefined;
            })
          : Promise.resolve(null),
        periodStats(dayStart),
        periodStats(new Date(dayStart.getTime() - 6 * DAY_MS)),
        periodStats(new Date(dayStart.getTime() - 29 * DAY_MS)),
      ]);
      const enabled = (await currentSender(settings)) !== null;
      return {
        enabled,
        provider: settings.provider,
        senderId: settings.senderId,
        balance: balance ?? null,
        balanceError: balance === undefined,
        lowBalance: typeof balance === 'number' && balance < settings.lowBalance,
        lowBalanceAt: settings.lowBalance,
        costPerSms: settings.costPerSms,
        rechargeUrl: SMS_RECHARGE_URL,
        today: todayStats,
        last7Days,
        last30Days,
      };
    },

    /** GET /admin/sms/logs: newest first. */
    async listLogs(
      query: AdminListSmsLogsQuery,
    ): Promise<{ data: SmsLog[]; meta: { nextCursor: string | null } }> {
      const and: Prisma.SmsLogWhereInput[] = [];
      if (query.status) and.push({ status: query.status });
      if (query.purpose) and.push({ purpose: query.purpose });
      if (query.phone) and.push({ phone: query.phone });
      const decoded = decodeCursor(query.cursor, cursorSchema);
      if (decoded) {
        const t = new Date(decoded.t);
        and.push({ OR: [{ createdAt: { lt: t } }, { createdAt: t, id: { lt: decoded.id } }] });
      }
      const rows = await prisma.smsLog.findMany({
        where: { AND: and },
        include: smsLogInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return { data: page.items.map(toSmsLog), meta: { nextCursor: page.nextCursor } };
    },

    /** POST /admin/sms/test (audit logged), at most SMS_TEST_MAX_PER_HOUR an hour. */
    async sendTest(adminId: string, phone: string, meta: RequestMeta): Promise<SmsLog | null> {
      const recent = await prisma.smsLog.count({
        where: { purpose: 'TEST', createdAt: { gt: new Date(now().getTime() - 60 * 60_000) } },
      });
      if (recent >= SMS_TEST_MAX_PER_HOUR) {
        throw new AppError(429, 'RATE_LIMITED', SMS_ERROR_MESSAGES.SMS_TEST_LIMIT);
      }
      let row: SmsLogRow | null;
      try {
        row = await send(
          phone,
          'Mistri 24/7: this is a test SMS. SMS is working.',
          'TEST',
          adminId,
        );
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw smsFailed();
      }
      await prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'SMS_TEST_SENT',
          entity: 'SmsLog',
          entityId: row?.id ?? 'test',
          after: { phone: maskPhone(phone) },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return row && toSmsLog(row);
    },
  };
}

export type SmsService = ReturnType<typeof createSmsService>;
