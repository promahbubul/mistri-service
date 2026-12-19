import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  idSchema,
  paginationQuerySchema,
  PAYMENT_ACCOUNTS_SETTING_KEY,
  paymentAccountsSchema,
  settlementStatusSchema,
  type AdminSettlement,
  type CreateSettlementData,
  type PaymentAccounts,
  type ReviewSettlementBody,
  type Settlement,
  type SettlementStatus,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import type { Storage } from '../../lib/storage.ts';
import { assertTrxIdUnused } from '../../lib/trx-id.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';

export interface SettlementsServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'verifyUpload' | 'tryPrivateUrl'>;
  notifier: Notifier;
}

const settlementInclude = {
  commissions: { select: { id: true }, orderBy: { createdAt: 'asc' } },
  worker: { select: { id: true, workerCode: true, user: { select: { name: true, phone: true } } } },
} satisfies Prisma.CommissionSettlementInclude;
type SettlementRow = Prisma.CommissionSettlementGetPayload<{ include: typeof settlementInclude }>;

const isSettlementMethod = (method: string): method is Settlement['method'] =>
  method === 'BKASH' || method === 'NAGAD' || method === 'ROCKET' || method === 'BANK_TRANSFER';

const notFound = () => new AppError(404, 'NOT_FOUND', 'পরিশোধের তথ্য পাওয়া যায়নি');

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

/**
 * List query for settlements: the shared pagination query plus a status filter. Not in
 * src/contracts yet (built only from its parts); move it there when Mahbub adds it.
 */
export const listSettlementsQuerySchema = paginationQuerySchema.extend({
  status: settlementStatusSchema.optional(),
});
export type ListSettlementsQuery = z.output<typeof listSettlementsQuerySchema>;

export function createSettlementsService({ prisma, storage, notifier }: SettlementsServiceDeps) {
  function toSettlement(row: SettlementRow): Settlement {
    // Rows are only created through POST /commissions/settlements, which allows these methods.
    if (!isSettlementMethod(row.method))
      throw new Error(`Unexpected settlement method ${row.method}`);
    return {
      id: row.id,
      workerId: row.workerId,
      amount: row.amount,
      method: row.method,
      trxId: row.trxId ?? '',
      senderAccount: row.senderAccount ?? '',
      proofUrl: row.proofKey ? storage.tryPrivateUrl(row.proofKey, 'PAYMENT_PROOF') : null,
      status: row.status,
      note: row.note,
      commissionIds: row.commissions.map(({ id }) => id),
      verifiedAt: row.verifiedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  const toAdminSettlement = (row: SettlementRow): AdminSettlement => ({
    ...toSettlement(row),
    worker: {
      id: row.worker.id,
      workerCode: row.worker.workerCode,
      name: row.worker.user.name,
      phone: row.worker.user.phone,
    },
  });

  async function findRow(id: string): Promise<SettlementRow> {
    const row = await prisma.commissionSettlement.findUnique({
      where: { id },
      include: settlementInclude,
    });
    if (!row) throw notFound();
    return row;
  }

  return {
    /**
     * POST /commissions/settlements: the worker sent commission to a platform account and
     * submits the TrxID (decision 0004). The commissions must be the worker's own, DUE and not
     * waiting in another PENDING settlement; the amount must equal their sum; the same method
     * and TrxID cannot be used again unless that settlement was rejected.
     */
    async create(
      userId: string,
      body: CreateSettlementData,
      meta: RequestMeta,
    ): Promise<Settlement> {
      const found = await prisma.worker.findUnique({
        where: { userId },
        select: { id: true, user: { select: { name: true } } },
      });
      if (!found) {
        throw new AppError(404, 'NOT_FOUND', 'আপনি এখনো মিস্ত্রী হিসেবে আবেদন করেননি');
      }
      const worker = { id: found.id, name: found.user.name };
      if (body.proofKey !== undefined) {
        await storage.verifyUpload(body.proofKey, 'PAYMENT_PROOF', userId, 'body.proofKey');
      }

      let created: CreatedNotification[] = [];
      const id = await prisma.$transaction(async (tx) => {
        // One submission per worker at a time, so the checks below cannot race.
        await tx.$queryRaw`SELECT id FROM workers WHERE id = ${worker.id} FOR UPDATE`;

        await assertTrxIdUnused(tx, body.method, body.trxId);

        const rows = await tx.$queryRaw<
          {
            id: string;
            workerId: string;
            status: string;
            amount: number | bigint;
            settlementStatus: SettlementStatus | null;
          }[]
        >`SELECT c.id, c.worker_id AS workerId, c.status, c.amount, s.status AS settlementStatus
          FROM commissions c LEFT JOIN commission_settlements s ON s.id = c.settlement_id
          WHERE c.id IN (${Prisma.join(body.commissionIds)}) FOR UPDATE`;
        const payable = rows.filter(
          (row) =>
            row.workerId === worker.id &&
            row.status === 'DUE' &&
            row.settlementStatus !== 'PENDING',
        );
        if (payable.length !== body.commissionIds.length) {
          throw new AppError(409, 'COMMISSION_NOT_DUE', 'বাছাই করা বকেয়ার কোনোটা আর বকেয়া নেই', [
            { path: 'body.commissionIds', message: 'তালিকাটা আবার দেখে নিন' },
          ]);
        }
        const sum = payable.reduce((total, row) => total + Number(row.amount), 0);
        if (sum !== body.amount) {
          throw new AppError(
            400,
            'SETTLEMENT_AMOUNT_MISMATCH',
            'টাকার পরিমাণ বকেয়ার সাথে মিলছে না',
            [{ path: 'body.amount', message: `বাছাই করা বকেয়ার মোট ${sum} পয়সা` }],
          );
        }

        const settlement = await tx.commissionSettlement.create({
          data: {
            workerId: worker.id,
            amount: body.amount,
            method: body.method,
            trxId: body.trxId,
            senderAccount: body.senderAccount,
            proofKey: body.proofKey ?? null,
            note: body.note ?? null,
          },
        });
        await tx.commission.updateMany({
          where: { id: { in: body.commissionIds } },
          data: { settlementId: settlement.id },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'SETTLEMENT_SUBMITTED',
            entity: 'CommissionSettlement',
            entityId: settlement.id,
            before: Prisma.DbNull,
            after: {
              amount: body.amount,
              method: body.method,
              trxId: body.trxId,
              commissionIds: body.commissionIds,
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        created = await notifier.record(tx, {
          type: 'SETTLEMENT_SUBMITTED',
          params: { amount: body.amount, ...(worker.name ? { workerName: worker.name } : {}) },
          data: { settlementId: settlement.id },
          to: {},
          actorId: userId,
        });
        return settlement.id;
      });
      void notifier.dispatch(created);
      return toSettlement(await findRow(id));
    },

    /** GET /commissions/settlements: the worker's own submissions, newest first. */
    async listMine(
      userId: string,
      query: ListSettlementsQuery,
    ): Promise<{ items: Settlement[]; nextCursor: string | null }> {
      const worker = await prisma.worker.findUnique({ where: { userId }, select: { id: true } });
      if (!worker) return { items: [], nextCursor: null };
      return list({ workerId: worker.id }, query, toSettlement);
    },

    /** GET /admin/settlements: every submission, newest first. */
    adminList(query: ListSettlementsQuery) {
      return list({}, query, toAdminSettlement);
    },

    /** GET /admin/settlements/:id. */
    async adminGet(id: string): Promise<AdminSettlement> {
      return toAdminSettlement(await findRow(id));
    },

    /**
     * POST /admin/settlements/:id/review: VERIFIED marks its commissions PAID; REJECTED leaves
     * them DUE (they can be submitted again). Only once (SETTLEMENT_ALREADY_REVIEWED).
     */
    async review(
      adminId: string,
      settlementId: string,
      body: ReviewSettlementBody,
      meta: RequestMeta,
    ): Promise<AdminSettlement> {
      const created = await prisma.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<{ status: SettlementStatus }[]>`
          SELECT status FROM commission_settlements WHERE id = ${settlementId} FOR UPDATE`;
        if (!row) throw notFound();
        if (row.status !== 'PENDING') {
          throw new AppError(409, 'SETTLEMENT_ALREADY_REVIEWED', 'এই পরিশোধ আগেই যাচাই হয়েছে');
        }
        const at = new Date();
        await tx.commissionSettlement.update({
          where: { id: settlementId },
          data: {
            status: body.decision,
            note: body.note ?? null,
            verifiedById: adminId,
            verifiedAt: at,
          },
        });
        if (body.decision === 'VERIFIED') {
          await tx.commission.updateMany({
            where: { settlementId, status: 'DUE' },
            data: { status: 'PAID' },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: `SETTLEMENT_${body.decision}`,
            entity: 'CommissionSettlement',
            entityId: settlementId,
            before: { status: row.status },
            after: { status: body.decision, ...(body.note ? { note: body.note } : {}) },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        // Plain read, no lock: submissions lock the worker row before settlements.
        const settlement = await tx.commissionSettlement.findUniqueOrThrow({
          where: { id: settlementId },
          select: { amount: true, worker: { select: { userId: true } } },
        });
        return notifier.record(tx, {
          type: body.decision === 'VERIFIED' ? 'SETTLEMENT_VERIFIED' : 'SETTLEMENT_REJECTED',
          params: { amount: settlement.amount, ...(body.note ? { reason: body.note } : {}) },
          data: { settlementId },
          to: { workerUserId: settlement.worker.userId },
          actorId: adminId,
        });
      });
      void notifier.dispatch(created);
      return toAdminSettlement(await findRow(settlementId));
    },

    /** GET /payment-accounts: where to send commission. An invalid stored value shows nothing. */
    async paymentAccounts(): Promise<PaymentAccounts> {
      const row = await prisma.appSetting.findUnique({
        where: { key: PAYMENT_ACCOUNTS_SETTING_KEY },
      });
      const parsed = paymentAccountsSchema.safeParse(row?.value ?? {});
      return parsed.success ? parsed.data : {};
    },

    /** PUT /admin/settings/payment-accounts: replaces the accounts, audit logged. */
    async updatePaymentAccounts(
      adminId: string,
      body: PaymentAccounts,
      meta: RequestMeta,
    ): Promise<PaymentAccounts> {
      const before = await prisma.appSetting.findUnique({
        where: { key: PAYMENT_ACCOUNTS_SETTING_KEY },
      });
      await prisma.$transaction(async (tx) => {
        await tx.appSetting.upsert({
          where: { key: PAYMENT_ACCOUNTS_SETTING_KEY },
          update: { value: body, updatedById: adminId },
          create: { key: PAYMENT_ACCOUNTS_SETTING_KEY, value: body, updatedById: adminId },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'SETTING_UPDATED',
            entity: 'AppSetting',
            entityId: 'payment_accounts',
            before: before?.value ?? Prisma.DbNull,
            after: body,
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return body;
    },
  };

  async function list<T>(
    scope: Prisma.CommissionSettlementWhereInput,
    query: ListSettlementsQuery,
    view: (row: SettlementRow) => T,
  ): Promise<{ items: T[]; nextCursor: string | null }> {
    const cursor = decodeCursor(query.cursor, cursorSchema);
    const at = cursor ? new Date(cursor.t) : undefined;
    const rows = await prisma.commissionSettlement.findMany({
      where: {
        AND: [
          scope,
          ...(query.status ? [{ status: query.status }] : []),
          ...(cursor && at
            ? [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }]
            : []),
        ],
      },
      include: settlementInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });
    const page = paginate(rows, query.limit, (row) => ({
      t: row.createdAt.toISOString(),
      id: row.id,
    }));
    return { items: page.items.map(view), nextCursor: page.nextCursor };
  }
}

export type SettlementsService = ReturnType<typeof createSettlementsService>;
