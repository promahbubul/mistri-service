import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  SHOP_DELIVERY_FEE_SETTING_KEY,
  SHOP_ERROR_MESSAGES,
  type AdminListProductsQuery,
  type Role,
  type AdminProduct,
  type CreateProductData,
  type ListProductsQuery,
  type Product,
  type ShopSettings,
  type UpdateProductData,
  type UpdateShopSettingsBody,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { loadShopSettings } from '../../lib/shop-settings.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import { toSkill } from '../catalog/skill.mapper.ts';

export interface ProductsServiceDeps {
  prisma: PrismaClient;
  storage: Storage;
}

const productInclude = {
  store: { select: { id: true, nameBn: true, isOwn: true } },
  images: { orderBy: { sortOrder: 'asc' } },
  skills: { include: { skill: true }, orderBy: { skillId: 'asc' } },
} as const satisfies Prisma.ProductInclude;

/** `{ data, meta: { nextCursor } }` of a cursor list. */
type Paginated<T> = { data: T[]; meta: { nextCursor: string | null } };

type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

/** Keyset of the list order: sortOrder, then name, then id. */
const cursorSchema = z.object({ s: z.number().int(), n: z.string(), id: z.string() });
type Cursor = z.infer<typeof cursorSchema>;

const notFound = () =>
  new AppError(404, 'PRODUCT_NOT_FOUND', SHOP_ERROR_MESSAGES.PRODUCT_NOT_FOUND);

function afterCursor(cursor: Cursor | undefined): Prisma.ProductWhereInput[] {
  if (!cursor) return [];
  return [
    {
      OR: [
        { sortOrder: { gt: cursor.s } },
        { sortOrder: cursor.s, nameBn: { gt: cursor.n } },
        { sortOrder: cursor.s, nameBn: cursor.n, id: { gt: cursor.id } },
      ],
    },
  ];
}

export function createProductsService({ prisma, storage }: ProductsServiceDeps) {
  function toProduct(row: ProductRow): Product {
    return {
      id: row.id,
      nameBn: row.nameBn,
      description: row.description,
      price: row.price,
      unit: row.unit,
      stock: row.stock,
      // Without Cloudinary (local runs) there is no URL: the image is left out, never faked.
      images: row.images.flatMap((image) => {
        const url = storage.tryPublicUrl(image.mediaKey);
        return url ? [{ key: image.mediaKey, url }] : [];
      }),
      skills: row.skills.map((link) => toSkill(link.skill, storage)),
    };
  }

  /** The cost price only reaches an ADMIN. */
  function toAdminProduct(row: ProductRow, role: Role): AdminProduct {
    return {
      ...toProduct(row),
      store: row.store,
      ...(role === 'ADMIN' ? { costPrice: row.costPrice } : {}),
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function list<T>(
    query: ListProductsQuery,
    filters: Prisma.ProductWhereInput[],
    map: (row: ProductRow) => T,
  ): Promise<Paginated<T>> {
    const cursor = decodeCursor(query.cursor, cursorSchema);
    const rows = await prisma.product.findMany({
      where: {
        AND: [
          ...filters,
          ...(query.skill !== undefined ? [{ skills: { some: { skillId: query.skill } } }] : []),
          ...(query.q ? [{ nameBn: { contains: query.q } }] : []),
          ...(query.inStock === true ? [{ stock: { gt: 0 } }] : []),
          ...(query.inStock === false ? [{ stock: 0 }] : []),
          ...afterCursor(cursor),
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { nameBn: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
      include: productInclude,
    });
    const page = paginate(rows, query.limit, (row) => ({
      s: row.sortOrder,
      n: row.nameBn,
      id: row.id,
    }));
    return { data: page.items.map(map), meta: { nextCursor: page.nextCursor } };
  }

  /** Every skill exists, else 400 at body.skillIds. */
  async function checkSkills(skillIds: readonly number[]): Promise<void> {
    const found = await prisma.skill.count({ where: { id: { in: [...skillIds] } } });
    if (found !== skillIds.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
        { path: 'body.skillIds', message: 'একটা বিভাগ পাওয়া যায়নি' },
      ]);
    }
  }

  /** Each key not already on the product must be this admin's PRODUCT upload. */
  async function checkImages(
    imageKeys: readonly string[],
    adminId: string,
    existing: ReadonlySet<string> = new Set(),
  ): Promise<void> {
    for (const [i, key] of imageKeys.entries()) {
      if (existing.has(key)) continue;
      await storage.verifyUpload(key, 'PRODUCT', adminId, `body.imageKeys.${i}`);
    }
  }

  /** The store exists and is active, else 400 at body.storeId. */
  async function checkStore(storeId: number): Promise<void> {
    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store?.isActive) {
      throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
        { path: 'body.storeId', message: 'দোকানটি পাওয়া যায়নি বা বন্ধ আছে' },
      ]);
    }
  }

  /** Only an ADMIN may set the cost price (403 for a MANAGER). */
  function checkCostPrice(role: Role, body: { costPrice?: number | null }): void {
    if (body.costPrice !== undefined && role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'কেনা দাম শুধু অ্যাডমিন দিতে পারেন');
    }
  }

  /** Our own store, where a product goes when none is chosen. */
  async function ownStoreId(): Promise<number> {
    const own = await prisma.store.findFirst({ where: { isOwn: true }, select: { id: true } });
    if (!own) throw new Error('The own store is missing: run the migrations');
    return own.id;
  }

  /** The fields an audit row records (no image URLs). */
  function auditView(row: ProductRow) {
    return {
      nameBn: row.nameBn,
      price: row.price,
      costPrice: row.costPrice,
      storeId: row.storeId,
      unit: row.unit,
      stock: row.stock,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      skillIds: row.skills.map((link) => link.skillId),
      imageKeys: row.images.map((image) => image.mediaKey),
    };
  }

  return {
    /** GET /products: active products only, no login. */
    listPublic(query: ListProductsQuery): Promise<Paginated<Product>> {
      return list(query, [{ isActive: true }], toProduct);
    },

    /** GET /products/:id: 404 for a missing or inactive product. */
    async getPublic(id: string): Promise<Product> {
      const row = await prisma.product.findFirst({
        where: { id, isActive: true },
        include: productInclude,
      });
      if (!row) throw notFound();
      return toProduct(row);
    },

    /** GET /admin/products: every product, optionally by isActive and store. */
    adminList(query: AdminListProductsQuery, role: Role): Promise<Paginated<AdminProduct>> {
      return list(
        query,
        [
          ...(query.isActive !== undefined ? [{ isActive: query.isActive }] : []),
          ...(query.storeId !== undefined ? [{ storeId: query.storeId }] : []),
        ],
        (row) => toAdminProduct(row, role),
      );
    },

    /** POST /admin/products */
    async create(
      adminId: string,
      role: Role,
      body: CreateProductData,
      meta: RequestMeta,
    ): Promise<AdminProduct> {
      if (body.costPrice != null) checkCostPrice(role, body);
      const storeId = body.storeId ?? (await ownStoreId());
      if (body.storeId !== undefined) await checkStore(body.storeId);
      await checkSkills(body.skillIds);
      await checkImages(body.imageKeys, adminId);
      const row = await prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            nameBn: body.nameBn,
            description: body.description,
            price: body.price,
            costPrice: body.costPrice ?? null,
            storeId,
            unit: body.unit,
            stock: body.stock,
            isActive: body.isActive,
            sortOrder: body.sortOrder,
            images: {
              create: body.imageKeys.map((mediaKey, sortOrder) => ({ mediaKey, sortOrder })),
            },
            skills: { create: body.skillIds.map((skillId) => ({ skillId })) },
          },
          include: productInclude,
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'PRODUCT_CREATED',
            entity: 'Product',
            entityId: product.id,
            after: auditView(product),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return product;
      });
      return toAdminProduct(row, role);
    },

    /** PATCH /admin/products/:id: imageKeys and skillIds replace the whole list. */
    async update(
      adminId: string,
      role: Role,
      id: string,
      body: UpdateProductData,
      meta: RequestMeta,
    ): Promise<AdminProduct> {
      checkCostPrice(role, body);
      const current = await prisma.product.findUnique({ where: { id }, include: productInclude });
      if (!current) throw notFound();
      if (body.storeId !== undefined && body.storeId !== current.storeId) {
        await checkStore(body.storeId);
      }
      if (body.skillIds) await checkSkills(body.skillIds);
      if (body.imageKeys) {
        const existing = new Set(current.images.map((image) => image.mediaKey));
        await checkImages(body.imageKeys, adminId, existing);
      }

      const row = await prisma.$transaction(async (tx) => {
        if (body.imageKeys) {
          await tx.productImage.deleteMany({ where: { productId: id } });
          await tx.productImage.createMany({
            data: body.imageKeys.map((mediaKey, sortOrder) => ({
              productId: id,
              mediaKey,
              sortOrder,
            })),
          });
        }
        if (body.skillIds) {
          await tx.productSkill.deleteMany({ where: { productId: id } });
          await tx.productSkill.createMany({
            data: body.skillIds.map((skillId) => ({ productId: id, skillId })),
          });
        }
        const product = await tx.product.update({
          where: { id },
          data: {
            ...(body.nameBn !== undefined ? { nameBn: body.nameBn } : {}),
            ...(body.description !== undefined ? { description: body.description } : {}),
            ...(body.price !== undefined ? { price: body.price } : {}),
            ...(body.costPrice !== undefined ? { costPrice: body.costPrice } : {}),
            ...(body.storeId !== undefined ? { storeId: body.storeId } : {}),
            ...(body.unit !== undefined ? { unit: body.unit } : {}),
            ...(body.stock !== undefined ? { stock: body.stock } : {}),
            ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
            ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          },
          include: productInclude,
        });
        const before = auditView(current);
        const after = auditView(product);
        const changed = (Object.keys(after) as (keyof typeof after)[]).filter(
          (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
        );
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'PRODUCT_UPDATED',
            entity: 'Product',
            entityId: id,
            before: Object.fromEntries(changed.map((key) => [key, before[key]])),
            after: Object.fromEntries(changed.map((key) => [key, after[key]])),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return product;
      });
      return toAdminProduct(row, role);
    },

    /** DELETE /admin/products/:id: only a product never ordered (409); its photos go too. */
    async remove(adminId: string, id: string, meta: RequestMeta): Promise<void> {
      const inUse = () =>
        new AppError(409, 'CONFLICT', 'এই পণ্যের অর্ডার আছে, তাই মোছা যাবে না। চাইলে বন্ধ রাখুন।');
      const keys = await prisma.$transaction(async (tx) => {
        const row = await tx.product.findUnique({ where: { id }, include: productInclude });
        if (!row) throw notFound();
        if ((await tx.orderItem.count({ where: { productId: id } })) > 0) throw inUse();
        try {
          await tx.product.delete({ where: { id } });
        } catch (err) {
          // Ordered between the count and the delete.
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
            throw inUse();
          }
          throw err;
        }
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'PRODUCT_DELETED',
            entity: 'Product',
            entityId: id,
            before: auditView(row),
            after: Prisma.DbNull,
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return row.images.map((image) => image.mediaKey);
      });
      // The product is gone already: a failed delete only leaves an orphan file behind.
      await Promise.allSettled(keys.map((key) => storage.destroy(key, 'PRODUCT')));
    },

    /** GET /shop/settings */
    getSettings(): Promise<ShopSettings> {
      return loadShopSettings(prisma);
    },

    /** PATCH /admin/shop/settings (audit logged) */
    async updateSettings(
      adminId: string,
      body: UpdateShopSettingsBody,
      meta: RequestMeta,
    ): Promise<ShopSettings> {
      const before = await loadShopSettings(prisma);
      await prisma.$transaction(async (tx) => {
        await tx.appSetting.upsert({
          where: { key: SHOP_DELIVERY_FEE_SETTING_KEY },
          update: { value: body.homeDeliveryFee, updatedById: adminId },
          create: {
            key: SHOP_DELIVERY_FEE_SETTING_KEY,
            value: body.homeDeliveryFee,
            updatedById: adminId,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'SETTING_UPDATED',
            entity: 'AppSetting',
            entityId: 'shop',
            before: { homeDeliveryFee: before.homeDeliveryFee },
            after: { homeDeliveryFee: body.homeDeliveryFee },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return loadShopSettings(prisma);
    },
  };
}

export type ProductsService = ReturnType<typeof createProductsService>;
