import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  STORE_ERROR_MESSAGES,
  type AdminListStoresQuery,
  type CreateStoreData,
  type Store,
  type StoreSales,
  type StoreSalesQuery,
  type UpdateStoreData,
} from '../../contracts/index.ts';

import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

import { loadStoreSales } from './store-sales.ts';

export interface StoresServiceDeps {
  prisma: PrismaClient;
}

const storeInclude = { _count: { select: { products: true } } } as const;
type StoreRow = Prisma.StoreGetPayload<{ include: typeof storeInclude }>;

const notFound = () => new AppError(404, 'STORE_NOT_FOUND', STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
const nameTaken = () =>
  new AppError(409, 'STORE_NAME_TAKEN', STORE_ERROR_MESSAGES.STORE_NAME_TAKEN, [
    { path: 'body.nameBn', message: STORE_ERROR_MESSAGES.STORE_NAME_TAKEN },
  ]);
const ownLocked = () =>
  new AppError(409, 'OWN_STORE_LOCKED', STORE_ERROR_MESSAGES.OWN_STORE_LOCKED);

const isUniqueClash = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

function toStore(row: StoreRow): Store {
  return {
    id: row.id,
    nameBn: row.nameBn,
    isOwn: row.isOwn,
    ownerName: row.ownerName,
    phone: row.phone,
    address: row.address,
    note: row.note,
    isActive: row.isActive,
    productCount: row._count.products,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The fields an audit row records. */
function auditView(row: StoreRow) {
  return {
    nameBn: row.nameBn,
    ownerName: row.ownerName,
    phone: row.phone,
    address: row.address,
    note: row.note,
    isActive: row.isActive,
  };
}

export function createStoresService({ prisma }: StoresServiceDeps) {
  return {
    /** GET /admin/stores: ours first, then by name. */
    async list(query: AdminListStoresQuery): Promise<Store[]> {
      const rows = await prisma.store.findMany({
        where: query.isActive !== undefined ? { isActive: query.isActive } : {},
        orderBy: [{ isOwn: 'desc' }, { nameBn: 'asc' }],
        include: storeInclude,
      });
      return rows.map(toStore);
    },

    /** GET /admin/stores/sales: sales and profit per store and product (ADMIN). */
    sales(query: StoreSalesQuery): Promise<StoreSales> {
      return loadStoreSales(prisma, query);
    },

    /** POST /admin/stores */
    async create(actorId: string, body: CreateStoreData, meta: RequestMeta): Promise<Store> {
      try {
        const row = await prisma.$transaction(async (tx) => {
          const store = await tx.store.create({ data: body, include: storeInclude });
          await tx.auditLog.create({
            data: {
              actorId,
              action: 'STORE_CREATED',
              entity: 'Store',
              entityId: String(store.id),
              after: auditView(store),
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          return store;
        });
        return toStore(row);
      } catch (err) {
        if (isUniqueClash(err)) throw nameTaken();
        throw err;
      }
    },

    /** PATCH /admin/stores/:id: our own store cannot be switched off. */
    async update(
      actorId: string,
      id: number,
      body: UpdateStoreData,
      meta: RequestMeta,
    ): Promise<Store> {
      const current = await prisma.store.findUnique({ where: { id }, include: storeInclude });
      if (!current) throw notFound();
      if (current.isOwn && body.isActive === false) throw ownLocked();
      try {
        const row = await prisma.$transaction(async (tx) => {
          const store = await tx.store.update({ where: { id }, data: body, include: storeInclude });
          const before = auditView(current);
          const after = auditView(store);
          const changed = (Object.keys(after) as (keyof typeof after)[]).filter(
            (key) => before[key] !== after[key],
          );
          await tx.auditLog.create({
            data: {
              actorId,
              action: 'STORE_UPDATED',
              entity: 'Store',
              entityId: String(id),
              before: Object.fromEntries(changed.map((key) => [key, before[key]])),
              after: Object.fromEntries(changed.map((key) => [key, after[key]])),
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          return store;
        });
        return toStore(row);
      } catch (err) {
        if (isUniqueClash(err)) throw nameTaken();
        throw err;
      }
    },

    /** DELETE /admin/stores/:id: only another store with no products or order lines (409). */
    async remove(actorId: string, id: number, meta: RequestMeta): Promise<void> {
      const inUse = () => new AppError(409, 'STORE_IN_USE', STORE_ERROR_MESSAGES.STORE_IN_USE);
      await prisma.$transaction(async (tx) => {
        const row = await tx.store.findUnique({ where: { id }, include: storeInclude });
        if (!row) throw notFound();
        if (row.isOwn) throw ownLocked();
        const lines = await tx.orderItem.count({ where: { storeId: id } });
        if (row._count.products > 0 || lines > 0) throw inUse();
        try {
          await tx.store.delete({ where: { id } });
        } catch (err) {
          // A product or order line arrived between the count and the delete.
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
            throw inUse();
          }
          throw err;
        }
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'STORE_DELETED',
            entity: 'Store',
            entityId: String(id),
            before: auditView(row),
            after: Prisma.DbNull,
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
    },
  };
}

export type StoresService = ReturnType<typeof createStoresService>;
