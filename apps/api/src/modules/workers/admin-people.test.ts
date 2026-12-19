import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createNidCrypto } from '../../lib/nid-crypto.ts';
import { createStorage, type CloudinaryAdmin } from '../../lib/storage.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);
// Made-up numbers only (AGENTS.md hard rule 3).
const NID = '1234567890';
const NEW_PHONE = '+8801700000790';
const nid = createNidCrypto({ encryptionKey: randomBytes(32), hashKey: randomBytes(32) });

type TestRole = 'CUSTOMER' | 'WORKER' | 'ADMIN' | 'MANAGER';

describe.skipIf(!testDatabaseUrl)('staff edit people (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  let admin: { id: string; auth: string };
  let manager: { id: string; auth: string };
  let counter = 0;
  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async (_id, { resourceType }) =>
      resourceType === 'video' ? null : { bytes: 100_000, format: 'jpg' },
    ),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: TestRole, name = 'রহিম মিয়া') {
    counter += 1;
    const user = await prisma.user.create({
      data: { phone: `+88017000007${String(counter % 90).padStart(2, '0')}`, name, role },
    });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, phone: user.phone, auth: `Bearer ${token}` };
  }

  const key = (prefix: string, userId: string) => `${prefix}/${userId}/${randomUUID()}`;

  const newWorker = (staffId: string, extra: Record<string, unknown> = {}) => ({
    phone: NEW_PHONE,
    name: 'করিম উদ্দিন',
    nidNumber: NID,
    nidFrontKey: key('nid', staffId),
    nidBackKey: key('nid', staffId),
    skillIds: [skillId],
    areaIds: [areaId],
    experienceYears: 5,
    ...extra,
  });

  const send = (method: 'get' | 'post' | 'patch' | 'delete', path: string, auth: string) =>
    request(app)[method](`/api/v1/admin${path}`).set('Authorization', auth);

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({
        data: { slug: `people-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'Plumber' },
      })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' } })).id;
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(
        { cloudName: 'demo-cloud', apiKey: '1', apiSecret: 'test-secret', folder: 'mistri-test' },
        cloudinaryAdmin,
      ),
      nid,
    });
  });
  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await resetAuthTables(prisma);
    cloudinaryAdmin.destroy.mockClear();
    admin = await createUser('ADMIN', 'অ্যাডমিন');
    manager = await createUser('MANAGER', 'ম্যানেজার');
  });

  describe('POST /admin/workers', () => {
    it('adds a worker with a new account and a temporary password', async () => {
      const res = await send('post', '/workers', manager.auth).send(newWorker(manager.id));
      expect(res.status).toBe(201);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.data.worker).toMatchObject({
        name: 'করিম উদ্দিন',
        phone: NEW_PHONE,
        status: 'PENDING_VERIFICATION',
      });
      expect(res.body.data.temporaryPassword).toMatch(/\S{8,}/);
      const user = await prisma.user.findUniqueOrThrow({ where: { phone: NEW_PHONE } });
      expect(user).toMatchObject({ role: 'WORKER', mustChangePassword: true });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'WORKER_APPLIED' } });
      expect(log.actorId).toBe(manager.id);
    });

    it('turns an existing customer into the worker and keeps their password', async () => {
      const customer = await createUser('CUSTOMER');
      const res = await send('post', '/workers', admin.auth).send(
        newWorker(admin.id, { phone: customer.phone }),
      );
      expect(res.status).toBe(201);
      expect(res.body.data.temporaryPassword).toBeNull();
      const again = await send('post', '/workers', admin.auth).send(
        newWorker(admin.id, { phone: customer.phone }),
      );
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('PHONE_ALREADY_REGISTERED');
    });

    it('leaves no account behind when the application is refused', async () => {
      expect((await send('post', '/workers', admin.auth).send(newWorker(admin.id))).status).toBe(
        201,
      );
      const phone = '+8801700000791';
      const sameNid = await send('post', '/workers', admin.auth).send(
        newWorker(admin.id, { phone }),
      );
      expect(sameNid.status).toBe(409);
      expect(sameNid.body.error.code).toBe('NID_ALREADY_REGISTERED');
      expect(await prisma.user.count({ where: { phone } })).toBe(0);
    });

    it('validates the form and refuses a customer', async () => {
      const bad = await send('post', '/workers', admin.auth).send(
        newWorker(admin.id, { nidNumber: '123' }),
      );
      expect(bad.status).toBe(400);
      const customer = await createUser('CUSTOMER');
      const res = await send('post', '/workers', customer.auth).send(newWorker(customer.id));
      expect(res.status).toBe(403);
    });
  });

  describe('PATCH /admin/workers/:id', () => {
    async function addWorker() {
      const res = await send('post', '/workers', admin.auth).send(newWorker(admin.id));
      expect(res.status).toBe(201);
      return res.body.data.worker as { id: string };
    }

    it('lets an admin change the photo, phone and NID, and deletes the old files', async () => {
      const { id } = await addWorker();
      const before = await prisma.worker.findUniqueOrThrow({ where: { id } });
      const phone = '+8801700000792';
      const nidFrontKey = key('nid', admin.id);
      const res = await send('patch', `/workers/${id}`, admin.auth).send({
        phone,
        avatarKey: key('avatars', admin.id),
        nidNumber: '9876543210',
        nidFrontKey,
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ phone });
      expect(res.body.data.avatarUrl).toContain('avatars/');
      const after = await prisma.worker.findUniqueOrThrow({ where: { id } });
      expect(after.nidFrontKey).toBe(nidFrontKey);
      expect(after.nidBackKey).toBe(before.nidBackKey);
      expect(nid.decrypt(after.nidNumberEnc)).toBe('9876543210');
      expect(cloudinaryAdmin.destroy).toHaveBeenCalledTimes(1);
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'WORKER_UPDATED' } });
      expect(JSON.stringify(log)).not.toContain('9876543210');
    });

    it('keeps the phone and NID from a manager, and refuses a phone in use', async () => {
      const { id } = await addWorker();
      for (const body of [{ phone: '+8801700000793' }, { nidNumber: '9876543210' }]) {
        expect((await send('patch', `/workers/${id}`, manager.auth).send(body)).status).toBe(403);
      }
      const photo = await send('patch', `/workers/${id}`, manager.auth).send({
        avatarKey: key('avatars', manager.id),
      });
      expect(photo.status).toBe(200);
      const customer = await createUser('CUSTOMER');
      const taken = await send('patch', `/workers/${id}`, admin.auth).send({
        phone: customer.phone,
      });
      expect(taken.status).toBe(409);
    });

    it('adds and deletes a portfolio photo', async () => {
      const { id } = await addWorker();
      const added = await send('post', `/workers/${id}/portfolio`, manager.auth).send({
        mediaKey: key('portfolio', manager.id),
        mediaType: 'IMAGE',
      });
      expect(added.status).toBe(201);
      const gone = await send(
        'delete',
        `/workers/${id}/portfolio/${added.body.data.id}`,
        manager.auth,
      );
      expect(gone.status).toBe(204);
      expect(await prisma.portfolioItem.count({ where: { workerId: id } })).toBe(0);
    });
  });

  describe('/admin/users/:id', () => {
    it('shows, edits and blocks a customer', async () => {
      const customer = await createUser('CUSTOMER');
      const shown = await send('get', `/users/${customer.id}`, manager.auth);
      expect(shown.status).toBe(200);
      expect(shown.body.data).toMatchObject({ phone: customer.phone, status: 'ACTIVE' });

      const path = `/users/${customer.id}`;
      const phone = '+8801700000794';
      expect((await send('patch', path, manager.auth).send({ phone })).status).toBe(403);
      const edited = await send('patch', path, admin.auth).send({ phone });
      expect(edited.body.data).toMatchObject({ phone, name: 'রহিম মিয়া' });

      const blocked = await send('patch', path, manager.auth).send({ status: 'BLOCKED' });
      expect(blocked.body.data.status).toBe('BLOCKED');
      const list = await send('get', '/users?status=BLOCKED', manager.auth);
      expect(list.body.data.map((row: { id: string }) => row.id)).toEqual([customer.id]);
      const none = await send('get', '/users?status=ACTIVE', manager.auth);
      expect(none.body.data).toEqual([]);
    });

    it('is 404 for a worker account and 400 without a change', async () => {
      const worker = await createUser('WORKER');
      expect((await send('get', `/users/${worker.id}`, admin.auth)).status).toBe(404);
      const customer = await createUser('CUSTOMER');
      expect((await send('patch', `/users/${customer.id}`, admin.auth).send({})).status).toBe(400);
    });
  });
});
