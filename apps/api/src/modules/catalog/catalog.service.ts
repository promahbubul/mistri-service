import {
  Prisma,
  type Area as AreaRow,
  type PrismaClient,
  type Skill as SkillRow,
} from '../../db/index.ts';
import {
  AREA_PARENT_TYPES,
  type AdminArea,
  type AdminSkill,
  type Area,
  type CreateAreaBody,
  type CreateSkillBody,
  type Skill,
  type UpdateAreaBody,
  type UpdateSkillBody,
} from '../../contracts/index.ts';

import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

import { toSkill } from './skill.mapper.ts';

export interface CatalogServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'tryPublicUrl' | 'verifyUpload' | 'destroy'>;
  logger?: { warn: (obj: object, msg: string) => void };
}

/** What the audit log records about a skill (no URLs). */
function skillAuditView(row: SkillRow) {
  return {
    slug: row.slug,
    nameBn: row.nameBn,
    nameEn: row.nameEn,
    icon: row.icon,
    imageKey: row.imageKey,
    group: row.group,
    isRemote: row.isRemote,
    commissionRateBps: row.commissionRateBps,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

function toAdminSkillWith(row: SkillRow, storage: CatalogServiceDeps['storage']): AdminSkill {
  return {
    ...toSkill(row, storage),
    imageKey: row.imageKey,
    commissionRateBps: row.commissionRateBps,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

export function toArea(row: AreaRow): Area {
  return {
    id: row.id,
    nameBn: row.nameBn,
    nameEn: row.nameEn,
    type: row.type,
    parentId: row.parentId,
  };
}

function toAdminArea(row: AreaRow): AdminArea {
  return { ...toArea(row), isActive: row.isActive };
}

const SKILL_ORDER = [
  { sortOrder: 'asc' },
  { id: 'asc' },
] satisfies Prisma.SkillOrderByWithRelationInput[];
const AREA_ORDER = { id: 'asc' } satisfies Prisma.AreaOrderByWithRelationInput;

const skillNotFound = () => new AppError(404, 'NOT_FOUND', 'বিভাগ পাওয়া যায়নি');
const areaNotFound = () => new AppError(404, 'NOT_FOUND', 'এলাকা পাওয়া যায়নি');
/** Bookings, orders and profiles keep pointing at it, so it can only be hidden. */
const inUse = () =>
  new AppError(409, 'CONFLICT', 'এটা আগে ব্যবহার হয়েছে, তাই মোছা যাবে না। চাইলে বন্ধ রাখুন।');
const duplicateArea = () =>
  new AppError(409, 'CONFLICT', 'এই নামে এখানে আগেই একটা এলাকা আছে', [
    { path: 'body.nameBn', message: 'এই নাম আগেই আছে' },
  ]);

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** Someone may start using it between the count and the delete: the foreign key says so. */
async function deleteUnused(remove: () => Promise<unknown>): Promise<void> {
  try {
    await remove();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') throw inUse();
    throw err;
  }
}

export function createCatalogService({ prisma, storage, logger }: CatalogServiceDeps) {
  const toAdminSkill = (row: SkillRow) => toAdminSkillWith(row, storage);

  /** A new picture must be this admin's SKILL upload, really stored and within the limits. */
  async function checkImage(
    imageKey: string | null | undefined,
    adminId: string,
    current?: string | null,
  ) {
    if (imageKey && imageKey !== current) {
      await storage.verifyUpload(imageKey, 'SKILL', adminId, 'body.imageKey');
    }
  }

  /** The skill is already saved: a failed delete only leaves an orphan file behind. */
  async function dropOldImage(oldKey: string | null, newKey: string | null) {
    if (!oldKey || oldKey === newKey) return;
    await storage.destroy(oldKey, 'SKILL').catch((err: unknown) => {
      logger?.warn({ err, oldKey }, 'Could not delete the old skill picture');
    });
  }

  function audit(
    tx: Prisma.TransactionClient,
    data: {
      actorId: string;
      action: string;
      entity: 'Skill' | 'Area';
      entityId: number;
      before: object | null;
      after: object | null;
      meta: RequestMeta;
    },
  ) {
    return tx.auditLog.create({
      data: {
        actorId: data.actorId,
        action: data.action,
        entity: data.entity,
        entityId: String(data.entityId),
        before: data.before ?? Prisma.DbNull,
        after: data.after ?? Prisma.DbNull,
        ip: data.meta.ip,
        userAgent: data.meta.userAgent,
      },
    });
  }

  /**
   * MySQL unique indexes ignore NULL, so @@unique([parentId, nameBn]) does not stop two top-level
   * areas with the same name: check those by hand.
   */
  async function assertTopLevelNameFree(
    tx: Prisma.TransactionClient,
    nameBn: string,
    exceptId?: number,
  ) {
    const clash = await tx.area.findFirst({
      where: { parentId: null, nameBn, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw duplicateArea();
  }

  return {
    /** Public: active skills in display order. */
    async listSkills(): Promise<Skill[]> {
      const rows = await prisma.skill.findMany({ where: { isActive: true }, orderBy: SKILL_ORDER });
      return rows.map((row) => toSkill(row, storage));
    },

    /** Public: active areas, flat (apps build the tree with buildAreaTree). */
    async listAreas(): Promise<Area[]> {
      const rows = await prisma.area.findMany({ where: { isActive: true }, orderBy: AREA_ORDER });
      return rows.map(toArea);
    },

    async adminListSkills(): Promise<AdminSkill[]> {
      const rows = await prisma.skill.findMany({ orderBy: SKILL_ORDER });
      return rows.map(toAdminSkill);
    },

    async adminListAreas(): Promise<AdminArea[]> {
      const rows = await prisma.area.findMany({ orderBy: AREA_ORDER });
      return rows.map(toAdminArea);
    },

    async createSkill(
      actorId: string,
      body: CreateSkillBody,
      meta: RequestMeta,
    ): Promise<AdminSkill> {
      await checkImage(body.imageKey, actorId);
      try {
        const row = await prisma.$transaction(async (tx) => {
          const created = await tx.skill.create({ data: body });
          await audit(tx, {
            actorId,
            action: 'SKILL_CREATED',
            entity: 'Skill',
            entityId: created.id,
            before: null,
            after: skillAuditView(created),
            meta,
          });
          return created;
        });
        return toAdminSkill(row);
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new AppError(409, 'CONFLICT', 'এই slug আগেই আছে', [
            { path: 'body.slug', message: 'এই slug আগেই আছে' },
          ]);
        }
        throw err;
      }
    },

    /** Changing commissionRateBps changes money: before and after go to the audit log. */
    async updateSkill(
      actorId: string,
      id: number,
      body: UpdateSkillBody,
      meta: RequestMeta,
    ): Promise<AdminSkill> {
      const current = await prisma.skill.findUnique({ where: { id } });
      if (!current) throw skillNotFound();
      await checkImage(body.imageKey, actorId, current.imageKey);
      const { before, updated } = await prisma.$transaction(async (tx) => {
        const before = await tx.skill.findUnique({ where: { id } });
        if (!before) throw skillNotFound();
        const updated = await tx.skill.update({ where: { id }, data: body });
        await audit(tx, {
          actorId,
          action: 'SKILL_UPDATED',
          entity: 'Skill',
          entityId: id,
          before: skillAuditView(before),
          after: skillAuditView(updated),
          meta,
        });
        return { before, updated };
      });
      await dropOldImage(before.imageKey, updated.imageKey);
      return toAdminSkill(updated);
    },

    /** DELETE /admin/skills/:id: only a skill nobody has used (409 otherwise). */
    async deleteSkill(actorId: string, id: number, meta: RequestMeta): Promise<void> {
      const imageKey = await prisma.$transaction(async (tx) => {
        const row = await tx.skill.findUnique({
          where: { id },
          include: { _count: { select: { workers: true, bookings: true, products: true } } },
        });
        if (!row) throw skillNotFound();
        if (Object.values(row._count).some((count) => count > 0)) throw inUse();
        await deleteUnused(() => tx.skill.delete({ where: { id } }));
        await audit(tx, {
          actorId,
          action: 'SKILL_DELETED',
          entity: 'Skill',
          entityId: id,
          before: skillAuditView(row),
          after: null,
          meta,
        });
        return row.imageKey;
      });
      await dropOldImage(imageKey, null);
    },

    /** DELETE /admin/areas/:id: only an area nobody has used, with nothing inside it. */
    async deleteArea(actorId: string, id: number, meta: RequestMeta): Promise<void> {
      await prisma.$transaction(async (tx) => {
        const row = await tx.area.findUnique({
          where: { id },
          include: {
            _count: { select: { children: true, workers: true, bookings: true, orders: true } },
          },
        });
        if (!row) throw areaNotFound();
        if (Object.values(row._count).some((count) => count > 0)) throw inUse();
        await deleteUnused(() => tx.area.delete({ where: { id } }));
        await audit(tx, {
          actorId,
          action: 'AREA_DELETED',
          entity: 'Area',
          entityId: id,
          before: toAdminArea(row),
          after: null,
          meta,
        });
      });
    },

    /** The parent must exist and be of a type AREA_PARENT_TYPES allows (the body schema checks the rest). */
    async createArea(actorId: string, body: CreateAreaBody, meta: RequestMeta): Promise<AdminArea> {
      const parentId = body.parentId ?? null;
      try {
        const row = await prisma.$transaction(async (tx) => {
          if (parentId === null) {
            await assertTopLevelNameFree(tx, body.nameBn);
          } else {
            const parent = await tx.area.findUnique({ where: { id: parentId } });
            if (!parent || !AREA_PARENT_TYPES[body.type].includes(parent.type)) {
              throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
                {
                  path: 'body.parentId',
                  message: parent ? 'এই ধরনের এলাকা এর ভেতরে হয় না' : 'এলাকা পাওয়া যায়নি',
                },
              ]);
            }
          }
          const created = await tx.area.create({
            data: { nameBn: body.nameBn, nameEn: body.nameEn ?? null, type: body.type, parentId },
          });
          await audit(tx, {
            actorId,
            action: 'AREA_CREATED',
            entity: 'Area',
            entityId: created.id,
            before: null,
            after: toAdminArea(created),
            meta,
          });
          return created;
        });
        return toAdminArea(row);
      } catch (err) {
        if (isUniqueViolation(err)) throw duplicateArea();
        throw err;
      }
    },

    async updateArea(
      actorId: string,
      id: number,
      body: UpdateAreaBody,
      meta: RequestMeta,
    ): Promise<AdminArea> {
      try {
        const row = await prisma.$transaction(async (tx) => {
          const before = await tx.area.findUnique({ where: { id } });
          if (!before) throw areaNotFound();
          if (body.nameBn !== undefined && before.parentId === null) {
            await assertTopLevelNameFree(tx, body.nameBn, id);
          }
          const updated = await tx.area.update({ where: { id }, data: body });
          await audit(tx, {
            actorId,
            action: 'AREA_UPDATED',
            entity: 'Area',
            entityId: id,
            before: toAdminArea(before),
            after: toAdminArea(updated),
            meta,
          });
          return updated;
        });
        return toAdminArea(row);
      } catch (err) {
        if (isUniqueViolation(err)) throw duplicateArea();
        throw err;
      }
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
