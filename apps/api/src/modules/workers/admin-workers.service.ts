import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  WORKER_ACTION_NOTIFICATIONS,
  areaWithDescendants,
  canChangeWorkerStatus,
  idSchema,
  type AdminCreateWorkerData,
  type AdminCreateWorkerResponse,
  type AdminListWorkersQuery,
  type AdminWorker,
  type Availability,
  type WorkerAction,
  type WorkerCertificateResponse,
  type WorkerNidResponse,
  type WorkerStatus,
} from '../../contracts/index.ts';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

import type { Env } from '../../config/env.ts';
import { decodeCursor, paginate } from '../../lib/cursor.ts';
import type { NidCrypto } from '../../lib/nid-crypto.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { Notifier } from '../notifications/notifier.ts';
import { generateTemporaryPassword } from '../users/users.service.ts';

import { toAdminWorker, workerInclude } from './workers.mapper.ts';
import { isDuplicatePhone, phoneTaken, type WorkersService } from './workers.service.ts';

export interface AdminWorkersServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'tryPublicUrl' | 'privateUrl'>;
  nid: NidCrypto;
  notifier: Notifier;
  env: Pick<Env, 'BCRYPT_COST'>;
  applications: Pick<WorkersService, 'apply'>;
}

/** The actions an admin takes here; REAPPLY belongs to the worker (POST /workers/apply). */
export type AdminWorkerAction = Exclude<WorkerAction, 'REAPPLY'>;

const WORKER_CODE_COUNTER = 'worker_code';

/** M247-001, M247-002, … (three digits at least, more once past 999). */
export function formatWorkerCode(n: number): string {
  return `M247-${String(n).padStart(3, '0')}`;
}

const workerNotFound = () => new AppError(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

export function createAdminWorkersService({
  prisma,
  storage,
  nid,
  notifier,
  env,
  applications,
}: AdminWorkersServiceDeps) {
  async function findAdminWorker(id: string): Promise<AdminWorker> {
    const row = await prisma.worker.findUnique({ where: { id }, include: workerInclude });
    if (!row) throw workerNotFound();
    return toAdminWorker(row, storage);
  }

  /** Next worker_code, inside the caller's transaction (the counter row stays locked until commit). */
  async function nextWorkerCode(tx: Prisma.TransactionClient): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO counters (name, value) VALUES (${WORKER_CODE_COUNTER}, 1)
      ON DUPLICATE KEY UPDATE value = value + 1`;
    const counter = await tx.counter.findUniqueOrThrow({ where: { name: WORKER_CODE_COUNTER } });
    return formatWorkerCode(counter.value);
  }

  return {
    /** GET /admin/workers: newest applications first; `q` matches name, phone or worker code. */
    async list(
      query: AdminListWorkersQuery,
    ): Promise<{ items: AdminWorker[]; nextCursor: string | null }> {
      const cursor = decodeCursor(query.cursor, cursorSchema);
      let areaIds: number[] | undefined;
      if (query.area !== undefined) {
        const areas = await prisma.area.findMany({
          select: { id: true, nameBn: true, nameEn: true, type: true, parentId: true },
        });
        areaIds = areaWithDescendants(areas, query.area);
      }
      const at = cursor ? new Date(cursor.t) : undefined;

      const filters: Prisma.WorkerWhereInput[] = [
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.skill !== undefined ? [{ skills: { some: { skillId: query.skill } } }] : []),
        ...(query.group ? [{ skills: { some: { skill: { group: query.group } } } }] : []),
        ...(areaIds ? [{ areas: { some: { areaId: { in: areaIds } } } }] : []),
        ...(query.q
          ? [
              {
                OR: [
                  { workerCode: { contains: query.q } },
                  { user: { name: { contains: query.q } } },
                  { user: { phone: { contains: query.q } } },
                ],
              },
            ]
          : []),
        ...(cursor && at
          ? [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }]
          : []),
      ];
      const rows = await prisma.worker.findMany({
        where: { AND: filters },
        include: workerInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return {
        items: page.items.map((row) => toAdminWorker(row, storage)),
        nextCursor: page.nextCursor,
      };
    },

    get: findAdminWorker,

    /**
     * POST /admin/workers: the staff apply for someone. The account comes first (the application
     * needs its id); when the application is refused, a new account is removed again.
     */
    async create(
      staffId: string,
      { phone, name, password, ...application }: AdminCreateWorkerData,
      meta: RequestMeta,
    ): Promise<AdminCreateWorkerResponse> {
      const existing = await prisma.user.findUnique({ where: { phone } });
      if (existing && existing.role !== 'CUSTOMER') throw phoneTaken();
      if (existing?.status === 'BLOCKED') {
        throw new AppError(409, 'USER_BLOCKED', 'এই নম্বরের গ্রাহক ব্লক করা, আগে ব্লক তুলুন', [
          { path: 'body.phone', message: 'এই নম্বরের গ্রাহক ব্লক করা' },
        ]);
      }
      let userId = existing?.id;
      let temporaryPassword: string | null = null;
      if (userId === undefined) {
        temporaryPassword = password ?? generateTemporaryPassword();
        const passwordHash = await bcrypt.hash(temporaryPassword, env.BCRYPT_COST);
        try {
          const user = await prisma.user.create({
            data: { phone, name, passwordHash, role: 'CUSTOMER', mustChangePassword: true },
          });
          userId = user.id;
        } catch (err) {
          if (isDuplicatePhone(err)) throw phoneTaken();
          throw err;
        }
      }
      try {
        await applications.apply({ userId, role: 'CUSTOMER' }, application, meta, staffId);
      } catch (err) {
        if (!existing) await prisma.user.delete({ where: { id: userId } });
        throw err;
      }
      if (existing) {
        await prisma.user.update({ where: { id: userId }, data: { name } });
        // A new role starts with a new sign-in.
        await prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      const worker = await prisma.worker.findUniqueOrThrow({
        where: { userId },
        include: workerInclude,
      });
      return { worker: toAdminWorker(worker, storage), temporaryPassword };
    },

    /**
     * Approve, reject, suspend, reinstate or block (rules: worker-status.ts). One transaction:
     * lock the worker row, check the move, apply its side effects, write audit_logs.
     */
    async changeStatus(
      adminId: string,
      workerId: string,
      action: AdminWorkerAction,
      reason: string | null,
      meta: RequestMeta,
    ): Promise<AdminWorker> {
      const created = await prisma.$transaction(async (tx) => {
        // Two admins pressing a button at once: the second waits here and then reads the new
        // status. A locking read returns the latest committed row, a plain read may not.
        const [worker] = await tx.$queryRaw<
          {
            status: WorkerStatus;
            availability: Availability;
            workerCode: string | null;
            userId: string;
          }[]
        >`SELECT status, availability, worker_code AS workerCode, user_id AS userId
          FROM workers WHERE id = ${workerId} FOR UPDATE`;
        if (!worker) throw workerNotFound();
        const next = canChangeWorkerStatus(worker.status, action, 'ADMIN');
        if (!next) {
          throw new AppError(409, 'CONFLICT', 'মিস্ত্রীর এখনকার অবস্থায় এটা করা যায় না', [
            { path: 'status', message: worker.status },
          ]);
        }

        const data: Prisma.WorkerUpdateInput = { status: next };
        if (action === 'APPROVE') {
          // A worker approved once keeps the code (e.g. after suspension); new ones get the next.
          if (!worker.workerCode) data.workerCode = await nextWorkerCode(tx);
          data.approvedAt = new Date();
          data.approvedBy = { connect: { id: adminId } };
          data.rejectionReason = null;
        }
        if (action === 'REJECT') data.rejectionReason = reason;
        if (action === 'SUSPEND' || action === 'BLOCK') data.availability = 'OFFLINE';
        const updated = await tx.worker.update({ where: { id: workerId }, data });

        if (action === 'BLOCK') {
          await tx.user.update({ where: { id: worker.userId }, data: { status: 'BLOCKED' } });
          await tx.refreshToken.updateMany({
            where: { userId: worker.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        if (action === 'UNBLOCK') {
          await tx.user.update({ where: { id: worker.userId }, data: { status: 'ACTIVE' } });
        }

        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: `WORKER_${action}`,
            entity: 'Worker',
            entityId: workerId,
            before: { status: worker.status, availability: worker.availability },
            after: {
              status: updated.status,
              availability: updated.availability,
              ...(updated.workerCode !== worker.workerCode
                ? { workerCode: updated.workerCode }
                : {}),
              ...(reason ? { reason } : {}),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return notifier.record(tx, {
          type: WORKER_ACTION_NOTIFICATIONS[action],
          params: {
            ...(updated.workerCode ? { workerCode: updated.workerCode } : {}),
            ...(reason ? { reason } : {}),
          },
          data: { workerId },
          to: { workerUserId: worker.userId },
          actorId: adminId,
        });
      });
      void notifier.dispatch(created);
      return findAdminWorker(workerId);
    },

    /**
     * GET /admin/workers/:id/nid: the decrypted number and 5-minute image links. Every view is
     * written to audit_logs (without the number). Never log the response.
     */
    async viewNid(
      adminId: string,
      workerId: string,
      meta: RequestMeta,
    ): Promise<WorkerNidResponse> {
      const worker = await prisma.worker.findUnique({
        where: { id: workerId },
        select: { id: true, nidNumberEnc: true, nidFrontKey: true, nidBackKey: true },
      });
      if (!worker) throw workerNotFound();
      const now = new Date();
      const front = storage.privateUrl(worker.nidFrontKey, 'NID', now);
      const back = storage.privateUrl(worker.nidBackKey, 'NID', now);
      const nidNumber = nid.decrypt(worker.nidNumberEnc);

      await prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'WORKER_NID_VIEWED',
          entity: 'Worker',
          entityId: worker.id,
          before: Prisma.DbNull,
          after: Prisma.DbNull,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return { nidNumber, frontUrl: front.url, backUrl: back.url, expiresAt: front.expiresAt };
    },

    /**
     * GET /admin/workers/:id/certificate: a 5-minute link to an engineer's degree certificate.
     * Every view is written to audit_logs, like the NID.
     */
    async viewCertificate(
      adminId: string,
      workerId: string,
      meta: RequestMeta,
    ): Promise<WorkerCertificateResponse> {
      const profile = await prisma.engineerProfile.findUnique({
        where: { workerId },
        select: { certificateKey: true },
      });
      if (!profile) throw new AppError(404, 'NOT_FOUND', 'এই মিস্ত্রীর কোনো সার্টিফিকেট নেই');
      const link = storage.privateUrl(profile.certificateKey, 'CERTIFICATE', new Date());
      await prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'WORKER_CERTIFICATE_VIEWED',
          entity: 'Worker',
          entityId: workerId,
          before: Prisma.DbNull,
          after: Prisma.DbNull,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      return { url: link.url, expiresAt: link.expiresAt };
    },
  };
}

export type AdminWorkersService = ReturnType<typeof createAdminWorkersService>;
