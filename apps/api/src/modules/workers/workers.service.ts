import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  isStaff,
  PORTFOLIO_MAX_ITEMS,
  type AdminUpdateWorkerData,
  type ApplyWorkerData,
  type Availability,
  type CreatePortfolioItemData,
  type MyWorkerProfile,
  type PortfolioItem,
  type UpdateWorkerProfileData,
} from '../../contracts/index.ts';
import type { Logger } from 'pino';

import type { NidCrypto } from '../../lib/nid-crypto.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';

import {
  toMyWorkerProfile,
  toPortfolioItem,
  workerInclude,
  type WorkerRow,
} from './workers.mapper.ts';

export interface WorkersServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'verifyUpload' | 'destroy' | 'tryPublicUrl'>;
  nid: NidCrypto;
  logger: Logger;
  notifier: Notifier;
}

type EngineerFields = NonNullable<ApplyWorkerData['engineer']>;

const notAWorker = () => new AppError(404, 'NOT_FOUND', 'আপনি এখনো মিস্ত্রী হিসেবে আবেদন করেননি');
const blocked = () =>
  new AppError(403, 'FORBIDDEN', 'আপনার মিস্ত্রী অ্যাকাউন্ট বন্ধ, সাপোর্টে যোগাযোগ করুন');

function invalid(path: string, message: string) {
  return new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [{ path, message }]);
}

/** P2002 on nid_number_hash. Prisma names the index or the fields depending on the adapter. */
function isDuplicateNid(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
  const meta = JSON.stringify(err.meta ?? {});
  return meta.includes('nid_number_hash') || meta.includes('nidNumberHash');
}

export function createWorkersService({
  prisma,
  storage,
  nid,
  logger,
  notifier,
}: WorkersServiceDeps) {
  async function findOwn(userId: string): Promise<WorkerRow> {
    const row = await prisma.worker.findUnique({ where: { userId }, include: workerInclude });
    if (!row) throw notAWorker();
    return row;
  }

  /**
   * Every id must exist and be active (the schema already checked count and uniqueness).
   * Returns whether a chosen skill is an ENGINEER one (undefined when no skills were sent).
   */
  async function assertCatalog(skillIds?: number[], areaIds?: number[]) {
    let engineer: boolean | undefined;
    if (skillIds) {
      const found = await prisma.skill.findMany({
        where: { id: { in: skillIds }, isActive: true },
        select: { group: true },
      });
      if (found.length !== skillIds.length) throw invalid('body.skillIds', 'এই বিভাগ পাওয়া যায়নি');
      engineer = found.some((skill) => skill.group === 'ENGINEER');
    }
    if (areaIds) {
      const found = await prisma.area.count({ where: { id: { in: areaIds }, isActive: true } });
      if (found !== areaIds.length) throw invalid('body.areaIds', 'এই এলাকা পাওয়া যায়নি');
    }
    return engineer;
  }

  /** Delete files that are no longer used. A failure only leaves an orphan file behind. */
  async function destroyQuietly(
    files: { key: string; purpose: 'NID' | 'AVATAR' | 'CERTIFICATE' }[],
  ) {
    for (const { key, purpose } of files) {
      await storage.destroy(key, purpose).catch((err: unknown) => {
        logger.warn({ err, purpose }, 'Could not delete an unused file');
      });
    }
  }

  const profileData = (body: UpdateWorkerProfileData) => ({
    ...(body.experienceYears !== undefined ? { experienceYears: body.experienceYears } : {}),
    ...(body.training !== undefined ? { training: body.training } : {}),
    ...(body.bio !== undefined ? { bio: body.bio } : {}),
    ...(body.dailyRate !== undefined ? { dailyRate: body.dailyRate } : {}),
    ...(body.contractNote !== undefined ? { contractNote: body.contractNote } : {}),
  });

  /** Only the fields that were sent. */
  const engineerData = (details: Partial<EngineerFields>) => ({
    ...(details.degree !== undefined ? { degree: details.degree } : {}),
    ...(details.institution !== undefined ? { institution: details.institution } : {}),
    ...(details.passingYear !== undefined ? { passingYear: details.passingYear } : {}),
    ...(details.membershipNo !== undefined ? { membershipNo: details.membershipNo } : {}),
    ...(details.consultationFee !== undefined ? { consultationFee: details.consultationFee } : {}),
    ...(details.certificateKey !== undefined ? { certificateKey: details.certificateKey } : {}),
  });

  async function replaceSkillsAndAreas(
    tx: Prisma.TransactionClient,
    workerId: string,
    skillIds?: number[],
    areaIds?: number[],
  ) {
    if (skillIds) {
      await tx.workerSkill.deleteMany({ where: { workerId } });
      await tx.workerSkill.createMany({ data: skillIds.map((skillId) => ({ workerId, skillId })) });
    }
    if (areaIds) {
      await tx.workerArea.deleteMany({ where: { workerId } });
      await tx.workerArea.createMany({ data: areaIds.map((areaId) => ({ workerId, areaId })) });
    }
  }

  /** One profile edit, shared by the worker and the staff. */
  async function saveProfile(
    worker: WorkerRow,
    body: UpdateWorkerProfileData,
    also?: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    const engineerSkill =
      (await assertCatalog(body.skillIds, body.areaIds)) ??
      worker.skills.some(({ skill }) => skill.group === 'ENGINEER');
    // Becoming an engineer needs the certificate, which only an application carries.
    if (engineerSkill && !worker.engineerProfile) {
      throw invalid(
        body.skillIds ? 'body.skillIds' : 'body.engineer',
        'ইঞ্জিনিয়ার বিভাগের জন্য ডিগ্রির সার্টিফিকেট লাগে, আবার আবেদন করুন',
      );
    }
    if (body.engineer && !engineerSkill) {
      throw invalid('body.engineer', 'ইঞ্জিনিয়ার বিভাগ বাছলে তবেই এই তথ্য লাগে');
    }
    await prisma.$transaction(async (tx) => {
      await tx.worker.update({ where: { id: worker.id }, data: profileData(body) });
      await replaceSkillsAndAreas(tx, worker.id, body.skillIds, body.areaIds);
      if (body.engineer && worker.engineerProfile) {
        await tx.engineerProfile.update({
          where: { workerId: worker.id },
          data: engineerData(body.engineer),
        });
      }
      await also?.(tx);
    });
  }

  return {
    /**
     * A customer becomes a worker (PENDING_VERIFICATION, users.role = WORKER), or a REJECTED worker
     * re-applies with a fixed application (REAPPLY). Everything else is 409 WORKER_ALREADY_APPLIED.
     */
    async apply(
      auth: AuthContext,
      body: ApplyWorkerData,
      meta: RequestMeta,
    ): Promise<{ created: boolean; profile: MyWorkerProfile }> {
      if (isStaff(auth.role)) {
        throw new AppError(403, 'FORBIDDEN', 'স্টাফ অ্যাকাউন্ট দিয়ে মিস্ত্রী হওয়া যায় না');
      }
      const existing = await prisma.worker.findUnique({ where: { userId: auth.userId } });
      if (existing && existing.status !== 'REJECTED') {
        throw new AppError(409, 'WORKER_ALREADY_APPLIED', 'আপনার আবেদন আগেই জমা আছে');
      }

      await storage.verifyUpload(body.nidFrontKey, 'NID', auth.userId, 'body.nidFrontKey');
      await storage.verifyUpload(body.nidBackKey, 'NID', auth.userId, 'body.nidBackKey');
      const user = await prisma.user.findUniqueOrThrow({ where: { id: auth.userId } });
      if (body.avatarKey !== undefined && body.avatarKey !== user.avatarKey) {
        await storage.verifyUpload(body.avatarKey, 'AVATAR', auth.userId, 'body.avatarKey');
      }
      const engineerSkill = await assertCatalog(body.skillIds, body.areaIds);
      if (engineerSkill && !body.engineer) {
        throw invalid('body.engineer', 'ইঞ্জিনিয়ারের তথ্য আর ডিগ্রির সার্টিফিকেট দিন');
      }
      if (!engineerSkill && body.engineer) {
        throw invalid('body.engineer', 'ইঞ্জিনিয়ার বিভাগ বাছলে তবেই এই তথ্য লাগে');
      }
      if (body.engineer) {
        await storage.verifyUpload(
          body.engineer.certificateKey,
          'CERTIFICATE',
          auth.userId,
          'body.engineer.certificateKey',
        );
      }
      const oldProfile = existing
        ? await prisma.engineerProfile.findUnique({ where: { workerId: existing.id } })
        : null;

      const nidFields = {
        nidNumberEnc: nid.encrypt(body.nidNumber),
        nidNumberHash: nid.hash(body.nidNumber),
        nidFrontKey: body.nidFrontKey,
        nidBackKey: body.nidBackKey,
      };
      const fields = { ...nidFields, ...profileData(body) };

      let workerId: string;
      try {
        let created: CreatedNotification[] = [];
        workerId = await prisma.$transaction(async (tx) => {
          const worker = existing
            ? await tx.worker.update({
                where: { id: existing.id },
                data: { ...fields, status: 'PENDING_VERIFICATION', rejectionReason: null },
              })
            : await tx.worker.create({ data: { ...fields, userId: auth.userId } });
          await replaceSkillsAndAreas(tx, worker.id, body.skillIds, body.areaIds);
          if (body.engineer) {
            const details = engineerData(body.engineer);
            await tx.engineerProfile.upsert({
              where: { workerId: worker.id },
              update: details,
              create: {
                workerId: worker.id,
                degree: body.engineer.degree,
                institution: body.engineer.institution,
                passingYear: body.engineer.passingYear,
                membershipNo: body.engineer.membershipNo ?? null,
                consultationFee: body.engineer.consultationFee ?? null,
                certificateKey: body.engineer.certificateKey,
              },
            });
          } else {
            await tx.engineerProfile.deleteMany({ where: { workerId: worker.id } });
          }
          await tx.user.update({
            where: { id: auth.userId },
            data: {
              role: 'WORKER',
              ...(body.avatarKey !== undefined ? { avatarKey: body.avatarKey } : {}),
            },
          });
          await tx.auditLog.create({
            data: {
              actorId: auth.userId,
              action: existing ? 'WORKER_REAPPLIED' : 'WORKER_APPLIED',
              entity: 'Worker',
              entityId: worker.id,
              // Never the NID number, not even encrypted.
              before: existing ? { status: existing.status, role: auth.role } : Prisma.DbNull,
              after: { status: 'PENDING_VERIFICATION', role: 'WORKER' },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          // A re-application is a new one for the admins too (WORKER_ACTION_NOTIFICATIONS.REAPPLY).
          created = await notifier.record(tx, {
            type: 'WORKER_APPLIED',
            params: user.name ? { workerName: user.name } : {},
            data: { workerId: worker.id },
            to: {},
            actorId: auth.userId,
          });
          return worker.id;
        });
        void notifier.dispatch(created);
      } catch (err) {
        if (isDuplicateNid(err)) {
          throw new AppError(409, 'NID_ALREADY_REGISTERED', 'এই NID দিয়ে আগেই একজন মিস্ত্রী আছেন', [
            { path: 'body.nidNumber', message: 'এই NID আগেই ব্যবহার হয়েছে' },
          ]);
        }
        throw err;
      }

      const unused: { key: string; purpose: 'NID' | 'AVATAR' | 'CERTIFICATE' }[] = [];
      if (oldProfile && oldProfile.certificateKey !== body.engineer?.certificateKey) {
        unused.push({ key: oldProfile.certificateKey, purpose: 'CERTIFICATE' });
      }
      if (existing) {
        for (const key of [existing.nidFrontKey, existing.nidBackKey]) {
          if (key !== body.nidFrontKey && key !== body.nidBackKey)
            unused.push({ key, purpose: 'NID' });
        }
      }
      if (user.avatarKey && body.avatarKey !== undefined && body.avatarKey !== user.avatarKey) {
        unused.push({ key: user.avatarKey, purpose: 'AVATAR' });
      }
      await destroyQuietly(unused);

      const row = await prisma.worker.findUniqueOrThrow({
        where: { id: workerId },
        include: workerInclude,
      });
      return { created: !existing, profile: toMyWorkerProfile(row, storage) };
    },

    async getMe(userId: string): Promise<MyWorkerProfile> {
      return toMyWorkerProfile(await findOwn(userId), storage);
    },

    /** Profile edits need no new review. A BLOCKED worker cannot edit. */
    async updateMe(userId: string, body: UpdateWorkerProfileData): Promise<MyWorkerProfile> {
      const worker = await findOwn(userId);
      if (worker.status === 'BLOCKED') throw blocked();
      await saveProfile(worker, body);
      return toMyWorkerProfile(await findOwn(userId), storage);
    },

    /**
     * PATCH /admin/workers/:id: the staff edit with the worker's own rules, plus the name.
     * Audit WORKER_UPDATED with the changed fields (never the NID).
     */
    async adminUpdate(
      staffId: string,
      workerId: string,
      { name, ...body }: AdminUpdateWorkerData,
      meta: RequestMeta,
    ): Promise<void> {
      const worker = await prisma.worker.findUnique({
        where: { id: workerId },
        include: workerInclude,
      });
      if (!worker) throw new AppError(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');
      await saveProfile(worker, body, async (tx) => {
        if (name !== undefined) {
          await tx.user.update({ where: { id: worker.userId }, data: { name } });
        }
        await tx.auditLog.create({
          data: {
            actorId: staffId,
            action: 'WORKER_UPDATED',
            entity: 'Worker',
            entityId: worker.id,
            after: {
              fields: Object.entries({ name, ...body })
                .filter(([, value]) => value !== undefined)
                .map(([key]) => key),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
    },

    /** Only APPROVED workers can go online, busy or on leave. */
    async setAvailability(userId: string, availability: Availability): Promise<MyWorkerProfile> {
      const worker = await findOwn(userId);
      if (worker.status !== 'APPROVED') {
        throw new AppError(403, 'WORKER_NOT_APPROVED', 'অনুমোদনের পরে এটা বদলানো যাবে');
      }
      await prisma.worker.update({ where: { id: worker.id }, data: { availability } });
      return toMyWorkerProfile(await findOwn(userId), storage);
    },

    async addPortfolioItem(userId: string, body: CreatePortfolioItemData): Promise<PortfolioItem> {
      const worker = await findOwn(userId);
      if (worker.status === 'BLOCKED') throw blocked();
      if (worker.portfolioItems.length >= PORTFOLIO_MAX_ITEMS) {
        throw new AppError(
          409,
          'PORTFOLIO_LIMIT_REACHED',
          `সর্বোচ্চ ${PORTFOLIO_MAX_ITEMS}টা ছবি বা ভিডিও রাখা যায়, পুরোনো একটা মুছুন`,
        );
      }
      const file = await storage.verifyUpload(body.mediaKey, 'PORTFOLIO', userId, 'body.mediaKey');
      if ((file.resourceType === 'video') !== (body.mediaType === 'VIDEO')) {
        throw invalid('body.mediaType', 'ফাইলের ধরনের সাথে মিলছে না');
      }
      const last = worker.portfolioItems.at(-1);
      const created = await prisma.portfolioItem.create({
        data: {
          workerId: worker.id,
          mediaKey: body.mediaKey,
          mediaType: body.mediaType,
          caption: body.caption ?? null,
          sortOrder: last ? last.sortOrder + 1 : 0,
        },
      });
      // verifyUpload succeeded, so Cloudinary is configured and the URL exists.
      const item = toPortfolioItem(created, storage);
      if (!item) throw new Error('Portfolio URL missing although the upload was verified');
      return item;
    },

    /** Deletes the item and then its file. Another worker's item is 404, like a missing one. */
    async deletePortfolioItem(userId: string, itemId: string): Promise<void> {
      const worker = await findOwn(userId);
      const item = worker.portfolioItems.find((i) => i.id === itemId);
      if (!item) throw new AppError(404, 'NOT_FOUND', 'ছবি বা ভিডিও পাওয়া যায়নি');
      await prisma.portfolioItem.delete({ where: { id: item.id } });
      await storage
        .destroy(item.mediaKey, 'PORTFOLIO', item.mediaType === 'VIDEO' ? 'video' : 'image')
        .catch((err: unknown) => logger.warn({ err }, 'Could not delete a portfolio file'));
    },
  };
}

export type WorkersService = ReturnType<typeof createWorkersService>;
