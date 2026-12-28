import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import {
  DEFAULT_SHOP_DELIVERY_FEE,
  SHOP_DELIVERY_FEE_SETTING_KEY,
  buildUploadKey,
} from '../../contracts/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createStorage, type CloudinaryAdmin } from '../../lib/storage.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
  ownStoreId,
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);

describe.skipIf(!testDatabaseUrl)('shop products and settings (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let wiring: number;
  let plumbing: number;
  type Account = { id: string; auth: string };
  let admin: Account;
  let customer: Account;
  let counter = 0;

  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async () => ({ bytes: 100_000, format: 'jpg' })),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: 'CUSTOMER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700005${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `শপ ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  const photo = (userId = admin.id) => buildUploadKey('PRODUCT', userId, randomUUID());

  function body(extra: Record<string, unknown> = {}) {
    return {
      nameBn: `ইলেকট্রিক তার ${TAG}`,
      price: 12_050,
      unit: 'METER',
      stock: 40,
      skillIds: [wiring],
      imageKeys: [photo()],
      ...extra,
    };
  }

  const createProduct = (extra: Record<string, unknown> = {}) =>
    request(app).post('/api/v1/admin/products').set('Authorization', admin.auth).send(body(extra));

  beforeAll(async () => {
    prisma = createTestPrisma();
    wiring = (
      await prisma.skill.create({
        data: { slug: `pw-${TAG}`, nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'E' },
      })
    ).id;
    plumbing = (
      await prisma.skill.create({ data: { slug: `pp-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(
        { cloudName: 'demo-cloud', apiKey: '1', apiSecret: 'test-secret', folder: 'mistri-test' },
        cloudinaryAdmin,
      ),
    });
  });

  afterAll(async () => {
    await prisma.product.deleteMany({
      where: { skills: { some: { skillId: { in: [wiring, plumbing] } } } },
    });
    await prisma.appSetting.deleteMany({ where: { key: SHOP_DELIVERY_FEE_SETTING_KEY } });
    await resetAuthTables(prisma);
    await prisma.skill.deleteMany({ where: { id: { in: [wiring, plumbing] } } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.product.deleteMany({
      where: { skills: { some: { skillId: { in: [wiring, plumbing] } } } },
    });
    await resetAuthTables(prisma);
    admin = await createUser('ADMIN');
    customer = await createUser('CUSTOMER');
  });

  describe('admin products', () => {
    it('creates a product with images and skills, and audits it', async () => {
      const keys = [photo(), photo()];
      const response = await createProduct({ imageKeys: keys, skillIds: [wiring, plumbing] });
      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        nameBn: `ইলেকট্রিক তার ${TAG}`,
        description: null,
        price: 12_050,
        unit: 'METER',
        stock: 40,
        isActive: true,
        sortOrder: 0,
      });
      expect(response.body.data.images.map((image: { key: string }) => image.key)).toEqual(keys);
      expect(response.body.data.images[0].url).toContain('demo-cloud');
      expect(response.body.data.skills.map((skill: { id: number }) => skill.id)).toEqual([
        wiring,
        plumbing,
      ]);

      const audit = await prisma.auditLog.findFirst({
        where: { action: 'PRODUCT_CREATED', entityId: response.body.data.id },
      });
      expect(audit?.actorId).toBe(admin.id);
      expect(audit?.after).toMatchObject({ price: 12_050, imageKeys: keys });
    });

    it("refuses another user's upload, a missing skill and a bad body", async () => {
      const foreign = await createProduct({ imageKeys: [photo(customer.id)] });
      expect(foreign.status).toBe(400);
      expect(foreign.body.error.details[0].path).toBe('body.imageKeys.0');

      const noSkill = await createProduct({ skillIds: [2_000_000_000] });
      expect(noSkill.status).toBe(400);
      expect(noSkill.body.error.details[0].path).toBe('body.skillIds');

      const bad = await createProduct({ price: 0, imageKeys: [] });
      expect(bad.status).toBe(400);
      expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
        'body.imageKeys',
        'body.price',
      ]);
    });

    it('updates a product, keeps old images without re-checking them, and audits the change', async () => {
      const created = await createProduct();
      const id = created.body.data.id as string;
      const oldKey = created.body.data.images[0].key as string;
      cloudinaryAdmin.resource.mockClear();

      const newKey = photo();
      const response = await request(app)
        .patch(`/api/v1/admin/products/${id}`)
        .set('Authorization', admin.auth)
        .send({ price: 15_000, imageKeys: [newKey, oldKey], skillIds: [plumbing] });
      expect(response.status).toBe(200);
      expect(response.body.data.price).toBe(15_000);
      expect(response.body.data.images.map((image: { key: string }) => image.key)).toEqual([
        newKey,
        oldKey,
      ]);
      expect(response.body.data.skills.map((skill: { id: number }) => skill.id)).toEqual([
        plumbing,
      ]);
      // Only the new key was looked up in Cloudinary.
      expect(cloudinaryAdmin.resource).toHaveBeenCalledTimes(1);

      const audit = await prisma.auditLog.findFirst({
        where: { action: 'PRODUCT_UPDATED', entityId: id },
      });
      expect(audit?.before).toEqual({
        price: 12_050,
        skillIds: [wiring],
        imageKeys: [oldKey],
      });
      expect(audit?.after).toEqual({
        price: 15_000,
        skillIds: [plumbing],
        imageKeys: [newKey, oldKey],
      });

      const missing = await request(app)
        .patch(`/api/v1/admin/products/${randomUUID()}`)
        .set('Authorization', admin.auth)
        .send({ price: 100 });
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('PRODUCT_NOT_FOUND');

      const empty = await request(app)
        .patch(`/api/v1/admin/products/${id}`)
        .set('Authorization', admin.auth)
        .send({});
      expect(empty.status).toBe(400);
    });

    it('lists every product for admins, filtered by isActive', async () => {
      await createProduct({ nameBn: `ক ${TAG}` });
      await createProduct({ nameBn: `খ ${TAG}`, isActive: false });
      const all = await request(app)
        .get(`/api/v1/admin/products?skill=${wiring}`)
        .set('Authorization', admin.auth);
      expect(all.status).toBe(200);
      expect(all.body.data).toHaveLength(2);
      const hidden = await request(app)
        .get(`/api/v1/admin/products?skill=${wiring}&isActive=false`)
        .set('Authorization', admin.auth);
      expect(hidden.body.data.map((p: { nameBn: string }) => p.nameBn)).toEqual([`খ ${TAG}`]);
    });

    it('deletes a product nobody ordered, and refuses one with an order', async () => {
      const remove = (id: string) =>
        request(app).delete(`/api/v1/admin/products/${id}`).set('Authorization', admin.auth);
      const { id } = (await createProduct()).body.data as { id: string };
      const order = await prisma.order.create({
        data: {
          orderNo: `O${TAG}`,
          buyerId: customer.id,
          deliveryMethod: 'PICKUP',
          phone: '+8801700000001',
          subtotal: 100,
          total: 100,
          paymentMethod: 'CASH',
          items: {
            create: [
              {
                productId: id,
                storeId: await ownStoreId(prisma),
                nameBn: 'পণ্য',
                unitPrice: 100,
                quantity: 1,
                lineTotal: 100,
              },
            ],
          },
        },
      });
      expect((await remove(id)).status).toBe(409);
      await prisma.order.delete({ where: { id: order.id } });
      expect((await remove(id)).status).toBe(204);
      expect((await remove(id)).status).toBe(404);
      expect(await prisma.auditLog.count({ where: { action: 'PRODUCT_DELETED' } })).toBe(1);
    });

    it('is for admins only', async () => {
      const asCustomer = await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', customer.auth)
        .send(body());
      expect(asCustomer.status).toBe(403);
      expect((await request(app).get('/api/v1/admin/products')).status).toBe(401);
      const settings = await request(app)
        .patch('/api/v1/admin/shop/settings')
        .set('Authorization', customer.auth)
        .send({ homeDeliveryFee: 1000 });
      expect(settings.status).toBe(403);
    });
  });

  describe('public shop', () => {
    it('lists only active products, sorted and paged, with filters', async () => {
      await createProduct({ nameBn: `খ পাইপ ${TAG}`, sortOrder: 1, skillIds: [plumbing] });
      await createProduct({
        nameBn: `ক পাইপ ${TAG}`,
        sortOrder: 1,
        skillIds: [plumbing],
        stock: 0,
      });
      await createProduct({ nameBn: `গ পাইপ ${TAG}`, sortOrder: 0, skillIds: [plumbing] });
      await createProduct({ nameBn: `লুকানো ${TAG}`, skillIds: [plumbing], isActive: false });

      const first = await request(app).get(`/api/v1/products?skill=${plumbing}&limit=2`);
      expect(first.status).toBe(200);
      expect(first.body.data.map((p: { nameBn: string }) => p.nameBn)).toEqual([
        `গ পাইপ ${TAG}`,
        `ক পাইপ ${TAG}`,
      ]);
      expect(first.body.data[0]).not.toHaveProperty('isActive');
      const second = await request(app).get(
        `/api/v1/products?skill=${plumbing}&limit=2&cursor=${first.body.meta.nextCursor}`,
      );
      expect(second.body.data.map((p: { nameBn: string }) => p.nameBn)).toEqual([`খ পাইপ ${TAG}`]);
      expect(second.body.meta.nextCursor).toBeNull();

      const inStock = await request(app).get(`/api/v1/products?skill=${plumbing}&inStock=true`);
      expect(inStock.body.data).toHaveLength(2);
      const search = await request(app).get(
        `/api/v1/products?q=${encodeURIComponent(`খ পাইপ ${TAG}`)}`,
      );
      expect(search.body.data).toHaveLength(1);
    });

    it('shows one active product and 404 for a hidden one', async () => {
      const shown = await createProduct();
      const hidden = await createProduct({ isActive: false });
      const response = await request(app).get(`/api/v1/products/${shown.body.data.id}`);
      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe(shown.body.data.id);
      const missing = await request(app).get(`/api/v1/products/${hidden.body.data.id}`);
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('PRODUCT_NOT_FOUND');
      expect((await request(app).get('/api/v1/products/not-an-id')).status).toBe(400);
    });
  });

  describe('shop settings', () => {
    it('reads the delivery fee and lets an admin change it, audited', async () => {
      await prisma.appSetting.deleteMany({ where: { key: SHOP_DELIVERY_FEE_SETTING_KEY } });
      const before = await request(app).get('/api/v1/shop/settings');
      expect(before.body.data).toEqual({ homeDeliveryFee: DEFAULT_SHOP_DELIVERY_FEE });

      const changed = await request(app)
        .patch('/api/v1/admin/shop/settings')
        .set('Authorization', admin.auth)
        .send({ homeDeliveryFee: 8_000 });
      expect(changed.status).toBe(200);
      expect(changed.body.data).toEqual({ homeDeliveryFee: 8_000 });
      expect((await request(app).get('/api/v1/shop/settings')).body.data.homeDeliveryFee).toBe(
        8_000,
      );
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'SETTING_UPDATED', entityId: 'shop' },
      });
      expect(audit?.before).toEqual({ homeDeliveryFee: DEFAULT_SHOP_DELIVERY_FEE });
      expect(audit?.after).toEqual({ homeDeliveryFee: 8_000 });

      const tooHigh = await request(app)
        .patch('/api/v1/admin/shop/settings')
        .set('Authorization', admin.auth)
        .send({ homeDeliveryFee: 100_001 });
      expect(tooHigh.status).toBe(400);
    });
  });
});
