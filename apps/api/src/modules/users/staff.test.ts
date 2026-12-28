import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { canOpenAdminSection } from '../../contracts/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { createNidCrypto } from '../../lib/nid-crypto.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

// Made-up numbers only (AGENTS.md hard rule 3).
const nid = createNidCrypto({ encryptionKey: randomBytes(32), hashKey: randomBytes(32) });
type TestRole = 'CUSTOMER' | 'WORKER' | 'ADMIN' | 'MANAGER';

describe('canOpenAdminSection', () => {
  it('gives a manager the daily work and keeps money, settings and staff for the admin', () => {
    expect(canOpenAdminSection('MANAGER', 'bookings')).toBe(true);
    expect(canOpenAdminSection('MANAGER', 'workers')).toBe(true);
    expect(canOpenAdminSection('MANAGER', 'settings')).toBe(false);
    expect(canOpenAdminSection('MANAGER', 'staff')).toBe(false);
    expect(canOpenAdminSection('MANAGER', 'stores')).toBe(true);
    expect(canOpenAdminSection('MANAGER', 'store-sales')).toBe(false);
    expect(canOpenAdminSection('ADMIN', 'staff')).toBe(true);
    expect(canOpenAdminSection('CUSTOMER', 'dashboard')).toBe(false);
  });
});

describe.skipIf(!testDatabaseUrl)('staff and the manager role (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let admin: { id: string; auth: string };
  let counter = 0;

  async function createUser(role: TestRole, name = 'স্টাফ') {
    counter += 1;
    const user = await prisma.user.create({
      data: { phone: `+88017000061${String(counter).padStart(2, '0')}`, name, role },
    });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, phone: user.phone, auth: `Bearer ${token}` };
  }

  beforeAll(() => {
    prisma = createTestPrisma();
    app = createApp({ env: testEnv, logger: testLogger, prisma, nid });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    admin = await createUser('ADMIN', 'অ্যাডমিন');
  });

  it('lets an admin add a manager with a one-time password, audited', async () => {
    expect((await request(app).get('/api/v1/admin/staff')).status).toBe(401);
    const res = await request(app)
      .post('/api/v1/admin/staff')
      .set('Authorization', admin.auth)
      .send({ phone: '01700006199', name: 'ম্যানেজার এক', role: 'MANAGER' });
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data.staff).toMatchObject({ phone: '+8801700006199', role: 'MANAGER' });
    expect(res.body.data.temporaryPassword).toEqual(expect.any(String));
    const user = await prisma.user.findUniqueOrThrow({ where: { phone: '+8801700006199' } });
    expect(user.mustChangePassword).toBe(true);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'STAFF_CREATED' } });
    expect(JSON.stringify(audit)).not.toContain(res.body.data.temporaryPassword);

    const list = await request(app).get('/api/v1/admin/staff').set('Authorization', admin.auth);
    expect(list.body.data.map((staff: { role: string }) => staff.role)).toEqual([
      'ADMIN',
      'MANAGER',
    ]);
  });

  it('promotes an existing customer and refuses a worker', async () => {
    const customer = await createUser('CUSTOMER', 'গ্রাহক');
    const promoted = await request(app)
      .post('/api/v1/admin/staff')
      .set('Authorization', admin.auth)
      .send({ phone: customer.phone, name: 'নতুন নাম', role: 'MANAGER' });
    expect(promoted.status).toBe(201);
    expect(promoted.body.data).toMatchObject({ temporaryPassword: null, staff: { name: 'গ্রাহক' } });

    const worker = await createUser('WORKER');
    const refused = await request(app)
      .post('/api/v1/admin/staff')
      .set('Authorization', admin.auth)
      .send({ phone: worker.phone, name: 'মিস্ত্রী', role: 'MANAGER' });
    expect(refused.status).toBe(409);
  });

  it('uses a typed password for a new staff member and for a promoted customer', async () => {
    const created = await request(app)
      .post('/api/v1/admin/staff')
      .set('Authorization', admin.auth)
      .send({
        phone: '01700006198',
        name: 'ম্যানেজার দুই',
        role: 'MANAGER',
        password: 'manager-pass-1',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.temporaryPassword).toBe('manager-pass-1');
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: '01700006198', password: 'manager-pass-1' });
    expect(login.status).toBe(200);
    expect(login.body.data.user).toMatchObject({ role: 'MANAGER', mustChangePassword: true });

    const customer = await createUser('CUSTOMER', 'গ্রাহক');
    const promoted = await request(app)
      .post('/api/v1/admin/staff')
      .set('Authorization', admin.auth)
      .send({ phone: customer.phone, name: 'গ্রাহক', role: 'ADMIN', password: 'admin-pass-22' });
    expect(promoted.body.data.temporaryPassword).toBe('admin-pass-22');
    const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
    expect(user.mustChangePassword).toBe(true);
    const audits = await prisma.auditLog.findMany({ where: { action: 'STAFF_CREATED' } });
    expect(JSON.stringify(audits)).not.toMatch(/manager-pass-1|admin-pass-22/);

    const short = await request(app)
      .post('/api/v1/admin/staff')
      .set('Authorization', admin.auth)
      .send({ phone: '01700006197', name: 'ছোট', role: 'MANAGER', password: 'x' });
    expect(short.status).toBe(400);
  });

  it('opens the daily work to a manager and keeps the rest for the admin', async () => {
    const manager = await createUser('MANAGER');
    const get = (path: string) =>
      request(app).get(`/api/v1/admin/${path}`).set('Authorization', manager.auth);
    for (const path of ['workers', 'bookings', 'users', 'complaints', 'stats', 'orders']) {
      expect([path, (await get(path)).status]).toEqual([path, 200]);
    }
    for (const path of ['staff', 'sms/settings', 'settlements', 'audit-logs', 'settings/access']) {
      expect([path, (await get(path)).status]).toEqual([path, 403]);
    }
  });

  it('stops a manager from resetting a staff password', async () => {
    const manager = await createUser('MANAGER');
    const other = await createUser('MANAGER');
    const customer = await createUser('CUSTOMER');
    const reset = (id: string) =>
      request(app)
        .post(`/api/v1/admin/users/${id}/reset-password`)
        .set('Authorization', manager.auth);
    expect((await reset(admin.id)).status).toBe(403);
    expect((await reset(other.id)).status).toBe(403);
    expect((await reset(customer.id)).status).toBe(200);
  });

  it('changes a role or blocks, but never yourself or the last admin', async () => {
    const manager = await createUser('MANAGER');
    const patch = (id: string, body: object, auth = admin.auth) =>
      request(app).patch(`/api/v1/admin/staff/${id}`).set('Authorization', auth).send(body);

    expect((await patch(admin.id, { role: 'MANAGER' })).status).toBe(400);
    expect((await patch(manager.id, { role: 'ADMIN' }, manager.auth)).status).toBe(403);

    const blocked = await patch(manager.id, { status: 'BLOCKED' });
    expect(blocked.status).toBe(200);
    expect(blocked.body.data).toMatchObject({ status: 'BLOCKED' });
    const removed = await patch(manager.id, { role: 'CUSTOMER', status: 'ACTIVE' });
    expect(removed.body.data).toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: manager.id } })).role).toBe(
      'CUSTOMER',
    );

    const second = await createUser('ADMIN');
    expect((await patch(second.id, { role: 'MANAGER' })).status).toBe(200);
    // Now `admin` is the only active admin, and nobody else can demote it.
    const other = await createUser('ADMIN');
    expect((await patch(admin.id, { status: 'BLOCKED' }, other.auth)).status).toBe(200);
    expect((await patch(other.id, { role: 'MANAGER' }, other.auth)).status).toBe(400);
  });

  it('lets the staff edit a worker and a customer, audited', async () => {
    const manager = await createUser('MANAGER');
    const workerUser = await createUser('WORKER', 'পুরোনো নাম');
    const worker = await prisma.worker.create({
      data: {
        userId: workerUser.id,
        nidNumberEnc: nid.encrypt('1234567890'),
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${workerUser.id}/${randomUUID()}`,
        nidBackKey: `nid/${workerUser.id}/${randomUUID()}`,
      },
    });
    const res = await request(app)
      .patch(`/api/v1/admin/workers/${worker.id}`)
      .set('Authorization', manager.auth)
      .send({ name: 'নতুন নাম', experienceYears: 7, bio: 'ভালো কাজ করি' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'নতুন নাম', experienceYears: 7 });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'WORKER_UPDATED' } });
    expect(audit.after).toEqual({ fields: ['name', 'experienceYears', 'bio'] });
    const empty = await request(app)
      .patch(`/api/v1/admin/workers/${worker.id}`)
      .set('Authorization', manager.auth)
      .send({});
    expect(empty.status).toBe(400);

    const customer = await createUser('CUSTOMER', 'গ্রাহক');
    const renamed = await request(app)
      .patch(`/api/v1/admin/users/${customer.id}`)
      .set('Authorization', manager.auth)
      .send({ name: 'গ্রাহক দুই' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data).toMatchObject({ name: 'গ্রাহক দুই' });
    const notCustomer = await request(app)
      .patch(`/api/v1/admin/users/${workerUser.id}`)
      .set('Authorization', manager.auth)
      .send({ name: 'অন্য' });
    expect(notCustomer.status).toBe(404);
  });
});
