import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  ACCESS_AUTO_BLOCK_HOURS,
  ACCESS_SETTINGS_KEY,
  CONTACT_SETTINGS_KEY,
  DEFAULT_ACCESS_SETTINGS,
  DEFAULT_CONTACT_SETTINGS,
  accessSettingsSchema,
  contactSettingsSchema,
  idSchema,
  type AccessBlock,
  type AccessBlockKind,
  type AccessBlockReason,
  type AccessSettings,
  type AdminListAccessBlocksQuery,
  type ContactSettings,
  type CreateAccessBlockBody,
  type SupportContact,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

export interface AccessServiceDeps {
  prisma: PrismaClient;
  now?: () => Date;
}

/** Who is asking for a code or an account. */
export interface AccessRequester {
  phone: string;
  deviceId: string | null;
  ip: string | null;
}

const DAY_MS = 24 * 60 * 60_000;
const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

export const accessBlocked = () =>
  new AppError(
    403,
    'ACCESS_BLOCKED',
    'এই ফোন বা ডিভাইস থেকে এখন নতুন অ্যাকাউন্ট খোলা যাবে না, সাপোর্টে যোগাযোগ করুন',
  );

const blockInclude = { createdBy: { select: { id: true, name: true } } } as const;
type BlockRow = Prisma.AccessBlockGetPayload<{ include: typeof blockInclude }>;

export function createAccessService({ prisma, now = () => new Date() }: AccessServiceDeps) {
  const isActive = (row: { expiresAt: Date | null }) =>
    row.expiresAt === null || row.expiresAt > now();

  function toAccessBlock(row: BlockRow): AccessBlock {
    return {
      id: row.id,
      kind: row.kind,
      value: row.value,
      effect: row.effect,
      reason: row.reason,
      note: row.note,
      hits: row.hits,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      active: isActive(row),
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async function getSettings(): Promise<AccessSettings> {
    const row = await prisma.appSetting.findUnique({ where: { key: ACCESS_SETTINGS_KEY } });
    const parsed = accessSettingsSchema.safeParse(row?.value);
    return parsed.success ? parsed.data : DEFAULT_ACCESS_SETTINGS;
  }

  async function getContactSettings(): Promise<ContactSettings> {
    const row = await prisma.appSetting.findUnique({ where: { key: CONTACT_SETTINGS_KEY } });
    const parsed = contactSettingsSchema.safeParse(row?.value);
    return parsed.success ? parsed.data : DEFAULT_CONTACT_SETTINGS;
  }

  /** Replaces one app_settings row and writes audit_logs SETTING_UPDATED, in one transaction. */
  async function saveSetting(
    key: string,
    value: AccessSettings | ContactSettings,
    adminId: string,
    meta: RequestMeta,
  ): Promise<void> {
    const before = await prisma.appSetting.findUnique({ where: { key } });
    await prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key },
        update: { value, updatedById: adminId },
        create: { key, value, updatedById: adminId },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'SETTING_UPDATED',
          entity: 'AppSetting',
          entityId: key,
          before: before?.value ?? Prisma.DbNull,
          after: value,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
  }

  /** The active rows matching the requester, by kind. */
  async function matches(who: AccessRequester) {
    const or: Prisma.AccessBlockWhereInput[] = [{ kind: 'PHONE', value: who.phone }];
    if (who.deviceId) or.push({ kind: 'DEVICE', value: who.deviceId });
    if (who.ip) or.push({ kind: 'IP', value: who.ip });
    const rows = await prisma.accessBlock.findMany({ where: { OR: or } });
    return rows.filter(isActive);
  }

  /** An automatic block (no actor). Replaces an expired one for the same value. */
  async function autoBlock(kind: AccessBlockKind, value: string, reason: AccessBlockReason) {
    const expiresAt =
      reason === 'TOO_MANY_ACCOUNTS'
        ? null
        : new Date(now().getTime() + ACCESS_AUTO_BLOCK_HOURS * 60 * 60_000);
    await prisma.accessBlock.upsert({
      where: { kind_value: { kind, value } },
      update: { effect: 'BLOCK', reason, expiresAt, note: null, hits: 1, createdById: null },
      create: { kind, value, effect: 'BLOCK', reason, expiresAt, hits: 1 },
    });
  }

  /**
   * Throws ACCESS_BLOCKED when an active BLOCK matches and no ALLOW does. Returns whether an ALLOW
   * matched (the automatic limits are then skipped).
   */
  async function assertNotBlocked(who: AccessRequester): Promise<{ allowed: boolean }> {
    const rows = await matches(who);
    if (rows.some((row) => row.effect === 'ALLOW')) return { allowed: true };
    const blocks = rows.filter((row) => row.effect === 'BLOCK');
    if (blocks.length > 0) {
      await prisma.accessBlock.updateMany({
        where: { id: { in: blocks.map((row) => row.id) } },
        data: { hits: { increment: 1 } },
      });
      throw accessBlocked();
    }
    return { allowed: false };
  }

  /** The device already opened as many accounts as allowed: blocked until an admin lifts it. */
  async function assertDeviceHasRoom(deviceId: string, settings: AccessSettings) {
    const accounts = await prisma.user.count({ where: { signupDeviceId: deviceId } });
    if (accounts >= settings.maxAccountsPerDevice) {
      await autoBlock('DEVICE', deviceId, 'TOO_MANY_ACCOUNTS');
      throw accessBlocked();
    }
  }

  return {
    getSettings,

    /** PUT /admin/settings/access: replaces the settings, audit logged. */
    async updateSettings(
      adminId: string,
      body: AccessSettings,
      meta: RequestMeta,
    ): Promise<AccessSettings> {
      await saveSetting(ACCESS_SETTINGS_KEY, body, adminId, meta);
      return body;
    },

    getContactSettings,

    /** PUT /admin/settings/contact: replaces the contact details, audit logged. */
    async updateContactSettings(
      adminId: string,
      body: ContactSettings,
      meta: RequestMeta,
    ): Promise<ContactSettings> {
      await saveSetting(CONTACT_SETTINGS_KEY, body, adminId, meta);
      return body;
    },

    /** GET /support-contact: how to reach the office; the phone falls back to the access one. */
    async supportContact(): Promise<SupportContact> {
      const [contact, access] = await Promise.all([getContactSettings(), getSettings()]);
      return { ...contact, phone: contact.phone ?? access.supportPhone };
    },

    /**
     * Before a sign-up code is sent: blocks, then the automatic limits (accounts per device,
     * codes per device and per IP in 24 hours).
     */
    async checkRegisterOtp(who: AccessRequester): Promise<void> {
      const { allowed } = await assertNotBlocked(who);
      if (allowed) return;
      const settings = await getSettings();
      const since = new Date(now().getTime() - DAY_MS);
      if (who.deviceId) {
        await assertDeviceHasRoom(who.deviceId, settings);
        const codes = await prisma.otpCode.count({
          where: { deviceId: who.deviceId, purpose: 'REGISTER', createdAt: { gt: since } },
        });
        if (codes >= settings.maxOtpPerDevicePerDay) {
          await autoBlock('DEVICE', who.deviceId, 'TOO_MANY_OTP_DEVICE');
          throw accessBlocked();
        }
      }
      if (who.ip) {
        const codes = await prisma.otpCode.count({
          where: { ip: who.ip, purpose: 'REGISTER', createdAt: { gt: since } },
        });
        if (codes >= settings.maxOtpPerIpPerDay) {
          await autoBlock('IP', who.ip, 'TOO_MANY_OTP_IP');
          throw accessBlocked();
        }
      }
    },

    /** Before a password-reset code: only blocks (a real user may reset from anywhere). */
    async checkResetOtp(who: AccessRequester): Promise<void> {
      await assertNotBlocked(who);
    },

    /** Before an account is created (also when SMS is off and the default OTP is used). */
    async checkRegister(who: AccessRequester): Promise<void> {
      const { allowed } = await assertNotBlocked(who);
      if (allowed || !who.deviceId) return;
      await assertDeviceHasRoom(who.deviceId, await getSettings());
    },

    /** GET /admin/access-blocks, newest first. */
    async list(
      query: AdminListAccessBlocksQuery,
    ): Promise<{ data: AccessBlock[]; meta: { nextCursor: string | null } }> {
      const and: Prisma.AccessBlockWhereInput[] = [];
      if (query.kind) and.push({ kind: query.kind });
      if (query.effect) and.push({ effect: query.effect });
      if (query.q) and.push({ value: { contains: query.q } });
      const decoded = decodeCursor(query.cursor, cursorSchema);
      if (decoded) {
        const t = new Date(decoded.t);
        and.push({ OR: [{ createdAt: { lt: t } }, { createdAt: t, id: { lt: decoded.id } }] });
      }
      const rows = await prisma.accessBlock.findMany({
        where: { AND: and },
        include: blockInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return { data: page.items.map(toAccessBlock), meta: { nextCursor: page.nextCursor } };
    },

    /** POST /admin/access-blocks: a block or an allow; the same kind and value is replaced. */
    async create(
      adminId: string,
      body: CreateAccessBlockBody,
      meta: RequestMeta,
    ): Promise<AccessBlock> {
      const expiresAt = body.hours ? new Date(now().getTime() + body.hours * 60 * 60_000) : null;
      const fields = {
        effect: body.effect,
        reason: 'MANUAL' as const,
        note: body.note ?? null,
        expiresAt,
        createdById: adminId,
      };
      const row = await prisma.$transaction(async (tx) => {
        const saved = await tx.accessBlock.upsert({
          where: { kind_value: { kind: body.kind, value: body.value } },
          update: { ...fields, hits: 0, createdAt: now() },
          create: { kind: body.kind, value: body.value, ...fields },
          include: blockInclude,
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'ACCESS_BLOCK_CREATED',
            entity: 'AccessBlock',
            entityId: saved.id,
            after: {
              kind: saved.kind,
              value: saved.value,
              effect: saved.effect,
              expiresAt: saved.expiresAt?.toISOString() ?? null,
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return saved;
      });
      return toAccessBlock(row);
    },

    /** DELETE /admin/access-blocks/:id. */
    async remove(adminId: string, id: string, meta: RequestMeta): Promise<void> {
      const row = await prisma.accessBlock.findUnique({ where: { id } });
      if (!row) throw new AppError(404, 'NOT_FOUND', 'ব্লকটি পাওয়া যায়নি');
      await prisma.$transaction(async (tx) => {
        await tx.accessBlock.delete({ where: { id } });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'ACCESS_BLOCK_REMOVED',
            entity: 'AccessBlock',
            entityId: id,
            before: { kind: row.kind, value: row.value, effect: row.effect, reason: row.reason },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
    },
  };
}

export type AccessService = ReturnType<typeof createAccessService>;
