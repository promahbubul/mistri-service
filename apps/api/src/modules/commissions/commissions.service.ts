import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  canWaiveCommission,
  COMMISSION_ERROR_MESSAGES,
  COMMISSION_SETTING_KEYS,
  idSchema,
  isCommissionOverdue,
  type AdminCommission,
  type AdminCommissionsResponse,
  type AdminListCommissionsQuery,
  type Commission,
  type CommissionSettings,
  type CommissionsResponse,
  type CommissionStatus,
  type ListCommissionsQuery,
  type SettlementStatus,
  type UpdateCommissionSettingsBody,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { loadCommissionSettings } from '../../lib/commission-settings.ts';
import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import { toSkill, type SkillUrls } from '../catalog/skill.mapper.ts';
import type { Notifier } from '../notifications/notifier.ts';

export interface CommissionsServiceDeps {
  prisma: PrismaClient;
  notifier: Notifier;
  storage: SkillUrls;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const commissionInclude = {
  booking: { select: { bookingNo: true, confirmedAt: true, skill: true } },
  settlement: { select: { status: true } },
  worker: { select: { id: true, workerCode: true, user: { select: { name: true, phone: true } } } },
} satisfies Prisma.CommissionInclude;
type CommissionRow = Prisma.CommissionGetPayload<{ include: typeof commissionInclude }>;

function toCommission(row: CommissionRow, urls: SkillUrls): Commission {
  const { skill } = row.booking;
  return {
    id: row.id,
    bookingId: row.bookingId,
    bookingNo: row.booking.bookingNo,
    skill: toSkill(skill, urls),
    // A commission is created at CONFIRM, so confirmedAt is set; createdAt is the same moment.
    confirmedAt: (row.booking.confirmedAt ?? row.createdAt).toISOString(),
    baseAmount: row.baseAmount,
    rateBps: row.rateBps,
    amount: row.amount,
    status: row.status,
    settlementStatus: row.settlement?.status ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toAdminCommission(row: CommissionRow, urls: SkillUrls): AdminCommission {
  return {
    ...toCommission(row, urls),
    worker: {
      id: row.worker.id,
      workerCode: row.worker.workerCode,
      name: row.worker.user.name,
      phone: row.worker.user.phone,
    },
  };
}

const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.CommissionOrderByWithRelationInput[];
const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

function afterCursor(cursor: string | undefined): Prisma.CommissionWhereInput[] {
  const decoded = decodeCursor(cursor, cursorSchema);
  if (!decoded) return [];
  const at = new Date(decoded.t);
  return [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: decoded.id } }] }];
}
const cursorOf = (row: { createdAt: Date; id: string }) => ({
  t: row.createdAt.toISOString(),
  id: row.id,
});

const notFound = () => new AppError(404, 'NOT_FOUND', 'কমিশন পাওয়া যায়নি');

export function createCommissionsService({
  prisma,
  notifier,
  storage,
  now = () => new Date(),
}: CommissionsServiceDeps) {
  /** Workers whose DUE commissions are past the limits right now. */
  async function overdueWorkerIds(settings: CommissionSettings, at: Date): Promise<string[]> {
    const groups = await prisma.commission.groupBy({
      by: ['workerId'],
      where: { status: 'DUE' },
      _sum: { amount: true },
      _min: { createdAt: true },
    });
    return groups
      .filter((group) =>
        isCommissionOverdue(
          { dueTotal: group._sum.amount ?? 0, oldestDueAt: group._min.createdAt },
          settings,
          at,
        ),
      )
      .map((group) => group.workerId);
  }

  return {
    /** GET /commissions: the signed-in worker's commissions and their dues. */
    async listMine(userId: string, query: ListCommissionsQuery): Promise<CommissionsResponse> {
      const worker = await prisma.worker.findUnique({ where: { userId }, select: { id: true } });
      if (!worker) {
        throw new AppError(404, 'NOT_FOUND', 'আপনি এখনো মিস্ত্রী হিসেবে আবেদন করেননি');
      }
      const [rows, due, settings] = await Promise.all([
        prisma.commission.findMany({
          where: {
            AND: [
              { workerId: worker.id },
              ...(query.status ? [{ status: query.status }] : []),
              ...afterCursor(query.cursor),
            ],
          },
          include: commissionInclude,
          orderBy: NEWEST_FIRST,
          take: query.limit + 1,
        }),
        prisma.commission.aggregate({
          where: { workerId: worker.id, status: 'DUE' },
          _sum: { amount: true },
          _count: { _all: true },
          _min: { createdAt: true },
        }),
        loadCommissionSettings(prisma),
      ]);
      const page = paginate(rows, query.limit, cursorOf);
      const dueTotal = due._sum.amount ?? 0;
      const oldestDueAt = due._min.createdAt;
      return {
        data: page.items.map((row) => toCommission(row, storage)),
        meta: {
          nextCursor: page.nextCursor,
          dueTotal,
          dueCount: due._count._all,
          oldestDueAt: oldestDueAt?.toISOString() ?? null,
          overdue: isCommissionOverdue({ dueTotal, oldestDueAt }, settings, now()),
        },
      };
    },

    /** GET /admin/commissions: totals cover every row matching the filter, not only the page. */
    async adminList(query: AdminListCommissionsQuery): Promise<AdminCommissionsResponse> {
      const filters: Prisma.CommissionWhereInput[] = [
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.workerId ? [{ workerId: query.workerId }] : []),
        ...(query.from ? [{ createdAt: { gte: new Date(query.from) } }] : []),
        ...(query.to ? [{ createdAt: { lt: new Date(query.to) } }] : []),
      ];
      if (query.overdueOnly) {
        const ids = await overdueWorkerIds(await loadCommissionSettings(prisma), now());
        filters.push({ status: 'DUE', workerId: { in: ids } });
      }

      const [rows, totals] = await Promise.all([
        prisma.commission.findMany({
          where: { AND: [...filters, ...afterCursor(query.cursor)] },
          include: commissionInclude,
          orderBy: NEWEST_FIRST,
          take: query.limit + 1,
        }),
        prisma.commission.groupBy({
          by: ['status'],
          where: { AND: filters },
          _sum: { amount: true },
        }),
      ]);
      const total = (status: CommissionStatus) =>
        totals.find((group) => group.status === status)?._sum.amount ?? 0;
      const page = paginate(rows, query.limit, cursorOf);
      return {
        data: page.items.map((row) => toAdminCommission(row, storage)),
        meta: {
          nextCursor: page.nextCursor,
          dueTotal: total('DUE'),
          paidTotal: total('PAID'),
          waivedTotal: total('WAIVED'),
        },
      };
    },

    /**
     * POST /admin/commissions/:id/waive: only a DUE commission that is not waiting in a PENDING
     * settlement (COMMISSION_NOT_DUE otherwise). Row locked, audit logged with the reason.
     */
    async waive(
      adminId: string,
      commissionId: string,
      reason: string,
      meta: RequestMeta,
    ): Promise<AdminCommission> {
      const created = await prisma.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<
          {
            status: CommissionStatus;
            settlementStatus: SettlementStatus | null;
            amount: number | bigint;
          }[]
        >`SELECT c.status, s.status AS settlementStatus, c.amount
          FROM commissions c LEFT JOIN commission_settlements s ON s.id = c.settlement_id
          WHERE c.id = ${commissionId} FOR UPDATE`;
        if (!row) throw notFound();
        if (!canWaiveCommission(row)) {
          throw new AppError(
            409,
            'COMMISSION_NOT_DUE',
            COMMISSION_ERROR_MESSAGES.COMMISSION_NOT_DUE,
          );
        }
        await tx.commission.update({ where: { id: commissionId }, data: { status: 'WAIVED' } });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'COMMISSION_WAIVED',
            entity: 'Commission',
            entityId: commissionId,
            before: { status: row.status, amount: Number(row.amount) },
            after: { status: 'WAIVED', reason },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        // Plain read, no lock: settlements lock the worker row before commissions.
        const commission = await tx.commission.findUniqueOrThrow({
          where: { id: commissionId },
          select: {
            bookingId: true,
            booking: { select: { bookingNo: true } },
            worker: { select: { userId: true } },
          },
        });
        return notifier.record(tx, {
          type: 'COMMISSION_WAIVED',
          params: { bookingNo: commission.booking.bookingNo, reason },
          data: { commissionId, bookingId: commission.bookingId },
          to: { workerUserId: commission.worker.userId },
          actorId: adminId,
        });
      });
      void notifier.dispatch(created);
      const row = await prisma.commission.findUniqueOrThrow({
        where: { id: commissionId },
        include: commissionInclude,
      });
      return toAdminCommission(row, storage);
    },

    /** GET /admin/settings/commission */
    getSettings(): Promise<CommissionSettings> {
      return loadCommissionSettings(prisma);
    },

    /**
     * PATCH /admin/settings/commission: writes only the sent keys, audit logged (before, after).
     * Existing commissions keep the rate they were created with.
     */
    async updateSettings(
      adminId: string,
      body: UpdateCommissionSettingsBody,
      meta: RequestMeta,
    ): Promise<CommissionSettings> {
      const before = await loadCommissionSettings(prisma);
      const fields = (Object.keys(COMMISSION_SETTING_KEYS) as (keyof CommissionSettings)[]).filter(
        (field) => body[field] !== undefined,
      );
      await prisma.$transaction(async (tx) => {
        for (const field of fields) {
          const value = body[field];
          if (value === undefined) continue;
          await tx.appSetting.upsert({
            where: { key: COMMISSION_SETTING_KEYS[field] },
            update: { value, updatedById: adminId },
            create: { key: COMMISSION_SETTING_KEYS[field], value, updatedById: adminId },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'SETTING_UPDATED',
            entity: 'AppSetting',
            entityId: 'commission',
            before: Object.fromEntries(fields.map((field) => [field, before[field]])),
            after: Object.fromEntries(fields.map((field) => [field, body[field]])),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return loadCommissionSettings(prisma);
    },
  };
}

export type CommissionsService = ReturnType<typeof createCommissionsService>;
