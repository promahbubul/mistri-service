import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { buildUploadKey } from '../../contracts/index.ts';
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

// The test database may hold seeded skills and areas that workers point at, so these tests only
// create and delete their own rows (names carry a run-unique tag).
const TAG = randomUUID().slice(0, 8);

describe.skipIf(!testDatabaseUrl)('catalog (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let adminAuth: string;
  let customerAuth: string;
  let adminId: string;
  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async (_id, { resourceType }) =>
      resourceType === 'image' ? { bytes: 100_000, format: 'png' } : null,
    ),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };
  const skillIds: number[] = [];
  const areaIds: number[] = [];

  beforeAll(() => {
    prisma = createTestPrisma();
  });
  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await resetAuthTables(prisma);
    cloudinaryAdmin.destroy.mockClear();
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(
        { cloudName: 'demo-cloud', apiKey: '1', apiSecret: 'test-secret', folder: 'mistri-test' },
        cloudinaryAdmin,
      ),
    });
    const admin = await prisma.user.create({
      data: { phone: '+8801700000011', name: 'Admin', role: 'ADMIN' },
    });
    const customer = await prisma.user.create({
      data: { phone: '+8801700000012', name: 'Customer', role: 'CUSTOMER' },
    });
    adminId = admin.id;
    adminAuth = `Bearer ${(await signAccessToken({ userId: admin.id, role: 'ADMIN' }, testEnv.JWT_ACCESS_SECRET)).token}`;
    customerAuth = `Bearer ${(await signAccessToken({ userId: customer.id, role: 'CUSTOMER' }, testEnv.JWT_ACCESS_SECRET)).token}`;
  });
  afterEach(async () => {
    // Children before parents (areas point at their parent with ON DELETE RESTRICT).
    for (const id of areaIds.splice(0).reverse()) {
      await prisma.area.deleteMany({ where: { id } });
    }
    await prisma.skill.deleteMany({ where: { id: { in: skillIds.splice(0) } } });
  });

  async function createSkill(body: Record<string, unknown> = {}) {
    const res = await request(app)
      .post('/api/v1/admin/skills')
      .set('Authorization', adminAuth)
      .send({ slug: `test-${TAG}`, nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'Electrician', ...body });
    if (res.status === 201) skillIds.push(res.body.data.id as number);
    return res;
  }

  async function createArea(body: Record<string, unknown>) {
    const res = await request(app)
      .post('/api/v1/admin/areas')
      .set('Authorization', adminAuth)
      .send(body);
    if (res.status === 201) areaIds.push(res.body.data.id as number);
    return res;
  }

  describe('skills', () => {
    it('admin creates a skill, the public list shows it without admin fields', async () => {
      const created = await createSkill({ icon: 'zap', commissionRateBps: 1000, sortOrder: 0 });
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        slug: `test-${TAG}`,
        icon: 'zap',
        commissionRateBps: 1000,
        isActive: true,
      });

      const list = await request(app).get('/api/v1/skills');
      expect(list.status).toBe(200);
      expect(list.headers['cache-control']).toBe('public, max-age=300');
      const mine = list.body.data.find((s: { id: number }) => s.id === created.body.data.id);
      expect(mine).toEqual({
        id: created.body.data.id,
        slug: `test-${TAG}`,
        nameBn: 'ইলেকট্রিশিয়ান',
        nameEn: 'Electrician',
        icon: 'zap',
        imageUrl: null,
        group: 'MISTRI',
        isRemote: false,
      });
    });

    it('admin adds an engineer skill with a picture; replacing it deletes the old file', async () => {
      const first = buildUploadKey('SKILL', adminId, randomUUID());
      const created = await createSkill({ group: 'ENGINEER', isRemote: true, imageKey: first });
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        group: 'ENGINEER',
        isRemote: true,
        imageKey: first,
      });
      expect(created.body.data.imageUrl).toContain(`mistri-test/${first}`);

      const second = buildUploadKey('SKILL', adminId, randomUUID());
      const patched = await request(app)
        .patch(`/api/v1/admin/skills/${created.body.data.id}`)
        .set('Authorization', adminAuth)
        .send({ imageKey: second });
      expect(patched.status).toBe(200);
      expect(patched.body.data.imageKey).toBe(second);
      expect(cloudinaryAdmin.destroy).toHaveBeenCalledWith(`mistri-test/${first}`, {
        resourceType: 'image',
        type: 'upload',
      });

      const removed = await request(app)
        .patch(`/api/v1/admin/skills/${created.body.data.id}`)
        .set('Authorization', adminAuth)
        .send({ imageKey: null });
      expect(removed.body.data).toMatchObject({ imageKey: null, imageUrl: null });
    });

    it("rejects a picture that is not this admin's SKILL upload", async () => {
      const other = buildUploadKey('SKILL', randomUUID(), randomUUID());
      const res = await createSkill({ imageKey: other });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('body.imageKey');
      const wrongPurpose = await createSkill({
        imageKey: buildUploadKey('PRODUCT', adminId, randomUUID()),
      });
      expect(wrongPurpose.status).toBe(400);
    });

    it('hides an inactive skill from the public list but not from admins', async () => {
      const { id } = (await createSkill()).body.data as { id: number };
      const patched = await request(app)
        .patch(`/api/v1/admin/skills/${id}`)
        .set('Authorization', adminAuth)
        .send({ isActive: false, commissionRateBps: 1500 });
      expect(patched.status).toBe(200);
      expect(patched.body.data).toMatchObject({ isActive: false, commissionRateBps: 1500 });

      const publicIds = (await request(app).get('/api/v1/skills')).body.data.map(
        (s: { id: number }) => s.id,
      );
      expect(publicIds).not.toContain(id);
      const adminIds = (
        await request(app).get('/api/v1/admin/skills').set('Authorization', adminAuth)
      ).body.data.map((s: { id: number }) => s.id);
      expect(adminIds).toContain(id);
    });

    it('writes the old and new commission rate to the audit log', async () => {
      const { id } = (await createSkill({ commissionRateBps: 1000 })).body.data as { id: number };
      await request(app)
        .patch(`/api/v1/admin/skills/${id}`)
        .set('Authorization', adminAuth)
        .send({ commissionRateBps: 1200 });
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'SKILL_UPDATED', entityId: String(id) },
      });
      expect(log.before).toMatchObject({ commissionRateBps: 1000 });
      expect(log.after).toMatchObject({ commissionRateBps: 1200 });
    });

    it('returns 409 for a slug that exists, 400 for a bad slug and 404 for an unknown id', async () => {
      await createSkill();
      const duplicate = await createSkill();
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe('CONFLICT');

      expect((await createSkill({ slug: 'Bad Slug' })).status).toBe(400);
      const missing = await request(app)
        .patch('/api/v1/admin/skills/999999999')
        .set('Authorization', adminAuth)
        .send({ nameBn: 'নতুন' });
      expect(missing.status).toBe(404);
    });
  });

  describe('areas', () => {
    it('creates a municipality with a ward, and checks the parent type', async () => {
      const town = await createArea({ nameBn: `পৌরসভা ${TAG}`, type: 'MUNICIPALITY' });
      expect(town.status).toBe(201);
      const ward = await createArea({
        nameBn: `ওয়ার্ড ${TAG}`,
        type: 'WARD',
        parentId: town.body.data.id,
      });
      expect(ward.status).toBe(201);
      expect(ward.body.data).toMatchObject({ parentId: town.body.data.id, nameEn: null });

      // A ward cannot sit inside a ward.
      const wrong = await createArea({
        nameBn: `ভুল ${TAG}`,
        type: 'WARD',
        parentId: ward.body.data.id,
      });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error.details[0].path).toBe('body.parentId');

      const list = await request(app).get('/api/v1/areas');
      expect(list.status).toBe(200);
      const ids = list.body.data.map((a: { id: number }) => a.id);
      expect(ids).toEqual(expect.arrayContaining([town.body.data.id, ward.body.data.id]));
    });

    it('returns 409 for a duplicate name, at the top level too', async () => {
      const body = { nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' };
      expect((await createArea(body)).status).toBe(201);
      const duplicate = await createArea(body);
      expect(duplicate.status).toBe(409);
    });

    it('hides an inactive area from the public list', async () => {
      const { id } = (await createArea({ nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' })).body.data as {
        id: number;
      };
      const patched = await request(app)
        .patch(`/api/v1/admin/areas/${id}`)
        .set('Authorization', adminAuth)
        .send({ isActive: false });
      expect(patched.status).toBe(200);
      const ids = (await request(app).get('/api/v1/areas')).body.data.map(
        (a: { id: number }) => a.id,
      );
      expect(ids).not.toContain(id);
    });
  });

  it('deletes an unused skill or area, and keeps one that is used', async () => {
    const remove = (path: string, auth = adminAuth) =>
      request(app).delete(`/api/v1/admin${path}`).set('Authorization', auth);
    const town = (await createArea({ nameBn: `পৌরসভা ${TAG}`, type: 'MUNICIPALITY' })).body
      .data as {
      id: number;
    };
    const ward = (await createArea({ nameBn: `ওয়ার্ড ${TAG}`, type: 'WARD', parentId: town.id }))
      .body.data as { id: number };
    // It still has a ward inside.
    expect((await remove(`/areas/${town.id}`)).status).toBe(409);
    expect((await remove(`/areas/${ward.id}`, customerAuth)).status).toBe(403);
    expect((await remove(`/areas/${ward.id}`)).status).toBe(204);
    expect((await remove(`/areas/${ward.id}`)).status).toBe(404);
    expect((await remove(`/areas/${town.id}`)).status).toBe(204);

    const skill = await prisma.skill.create({
      data: { slug: `del-${TAG}`, nameBn: 'মোছার বিভাগ', nameEn: 'Delete' },
    });
    const product = await prisma.product.create({
      data: {
        nameBn: `পণ্য ${TAG}`,
        storeId: await ownStoreId(prisma),
        price: 100,
        unit: 'PIECE',
        stock: 1,
        skills: { create: [{ skillId: skill.id }] },
      },
    });
    expect((await remove(`/skills/${skill.id}`)).status).toBe(409);
    await prisma.product.delete({ where: { id: product.id } });
    expect((await remove(`/skills/${skill.id}`)).status).toBe(204);
    expect(await prisma.auditLog.count({ where: { action: 'SKILL_DELETED' } })).toBe(1);
  });

  it('returns 401 without a token and 403 for a non-admin', async () => {
    expect((await request(app).get('/api/v1/admin/skills')).status).toBe(401);
    const res = await request(app).post('/api/v1/admin/areas').set('Authorization', customerAuth);
    expect(res.status).toBe(403);
  });
});
