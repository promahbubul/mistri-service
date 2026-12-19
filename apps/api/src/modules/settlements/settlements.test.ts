import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { PAYMENT_ACCOUNTS_SETTING_KEY } from '../../contracts/index.ts';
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
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);

describe.skipIf(!testDatabaseUrl)('commission settlements (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  let accountsBefore: { value: unknown } | null;
  type Account = { id: string; auth: string };
  let admin: Account;
  let customer: Account;
  let workerA: Account & { workerId: string };
  let workerB: Account & { workerId: string };
  // a1, a2: worker A's DUE commissions; aPaid: already PAID; b1: worker B's DUE commission.
  const c = { a1: '', a2: '', aPaid: '', b1: '' };
  let counter = 0;

  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async (_id, { resourceType }) =>
      resourceType === 'image' ? { bytes: 100_000, format: 'jpg' } : null,
    ),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700000${String(900 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `ব্যবহারকারী ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createWorker() {
    const account = await createUser('WORKER');
    const worker = await prisma.worker.create({
      data: {
        userId: account.id,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${account.id}/${randomUUID()}`,
        nidBackKey: `nid/${account.id}/${randomUUID()}`,
        status: 'APPROVED',
      },
    });
    return { ...account, workerId: worker.id };
  }

  async function commission(workerId: string, amount: number, status: 'DUE' | 'PAID' = 'DUE') {
    counter += 1;
    const booking = await prisma.booking.create({
      data: {
        bookingNo: `B${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: customer.id,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(),
        status: 'CONFIRMED',
        finalAmount: amount * 10,
        confirmedAt: new Date(),
      },
    });
    const row = await prisma.commission.create({
      data: {
        bookingId: booking.id,
        workerId,
        rateBps: 1000,
        baseAmount: amount * 10,
        amount,
        status,
      },
    });
    return row.id;
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    accountsBefore = await prisma.appSetting.findUnique({
      where: { key: PAYMENT_ACCOUNTS_SETTING_KEY },
    });
    skillId = (
      await prisma.skill.create({ data: { slug: `t-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ই ${TAG}`, type: 'UNION' } })).id;
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    // Put the shared test database's payment accounts back as we found them.
    await prisma.appSetting.deleteMany({ where: { key: PAYMENT_ACCOUNTS_SETTING_KEY } });
    if (accountsBefore) {
      await prisma.appSetting.create({
        data: { key: PAYMENT_ACCOUNTS_SETTING_KEY, value: accountsBefore.value as object },
      });
    }
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // A fresh app per test: the per-IP submit rate limit lives in memory.
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(
        { cloudName: 'demo-cloud', apiKey: '1', apiSecret: 'test-secret', folder: 'mistri-test' },
        cloudinaryAdmin,
      ),
    });
    await resetAuthTables(prisma);
    admin = await createUser('ADMIN');
    customer = await createUser('CUSTOMER');
    workerA = await createWorker();
    workerB = await createWorker();
    c.a1 = await commission(workerA.workerId, 2_400);
    c.a2 = await commission(workerA.workerId, 1_600);
    c.aPaid = await commission(workerA.workerId, 500, 'PAID');
    c.b1 = await commission(workerB.workerId, 900);
  });

  const submit = (auth: string, body: object) =>
    request(app).post('/api/v1/commissions/settlements').set('Authorization', auth).send(body);
  const body = (extra: Record<string, unknown> = {}) => ({
    commissionIds: [c.a1, c.a2],
    amount: 4_000,
    method: 'BKASH',
    trxId: 'abc123xyz',
    senderAccount: '01700000999',
    ...extra,
  });
  const review = (id: string, payload: object) =>
    request(app)
      .post(`/api/v1/admin/settlements/${id}/review`)
      .set('Authorization', admin.auth)
      .send(payload);

  describe('POST /commissions/settlements', () => {
    it('submits a PENDING settlement linked to the commissions', async () => {
      const proofKey = `payment-proof/${workerA.id}/${randomUUID()}`;
      const res = await submit(workerA.auth, body({ proofKey }));
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        workerId: workerA.workerId,
        amount: 4_000,
        method: 'BKASH',
        trxId: 'ABC123XYZ',
        senderAccount: '+8801700000999',
        status: 'PENDING',
        verifiedAt: null,
      });
      expect(res.body.data.commissionIds.sort()).toEqual([c.a1, c.a2].sort());
      expect(res.body.data.proofUrl).toMatch(/^https:\/\/api\.cloudinary\.com\//);
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'SETTLEMENT_SUBMITTED' },
      });
      expect(log).toMatchObject({ actorId: workerA.id, entityId: res.body.data.id });

      // The commissions now wait in a pending settlement: they cannot be sent twice or waived.
      const again = await submit(workerA.auth, body({ trxId: 'OTHER1234' }));
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('COMMISSION_NOT_DUE');
      const mine = await request(app).get('/api/v1/commissions').set('Authorization', workerA.auth);
      expect(mine.body.data.find((row: { id: string }) => row.id === c.a1).settlementStatus).toBe(
        'PENDING',
      );
    });

    it('needs the exact sum, own DUE commissions and an unused TrxID', async () => {
      const wrongSum = await submit(workerA.auth, body({ amount: 3_999 }));
      expect(wrongSum.status).toBe(400);
      expect(wrongSum.body.error.code).toBe('SETTLEMENT_AMOUNT_MISMATCH');

      const others = await submit(workerA.auth, body({ commissionIds: [c.b1], amount: 900 }));
      expect(others.status).toBe(409);
      const paid = await submit(workerA.auth, body({ commissionIds: [c.aPaid], amount: 500 }));
      expect(paid.status).toBe(409);

      expect((await submit(workerA.auth, body())).status).toBe(201);
      const reused = await submit(
        workerB.auth,
        body({ commissionIds: [c.b1], amount: 900, trxId: 'ABC123XYZ' }),
      );
      expect(reused.status).toBe(409);
      expect(reused.body.error.code).toBe('TRX_ID_ALREADY_USED');
    });

    it('refuses a bad wallet number, a customer and no token', async () => {
      const badNumber = await submit(workerA.auth, body({ senderAccount: '12345' }));
      expect(badNumber.status).toBe(400);
      expect(badNumber.body.error.details[0].path).toBe('body.senderAccount');
      expect((await submit(customer.auth, body())).status).toBe(403);
      expect((await request(app).post('/api/v1/commissions/settlements').send(body())).status).toBe(
        401,
      );
    });
  });

  describe('POST /admin/settlements/:id/review', () => {
    it('verifies: the commissions become PAID, once', async () => {
      const { id } = (await submit(workerA.auth, body())).body.data;
      const listed = await request(app)
        .get('/api/v1/admin/settlements')
        .query({ status: 'PENDING' })
        .set('Authorization', admin.auth);
      expect(listed.body.data.map((row: { id: string }) => row.id)).toEqual([id]);
      const one = await request(app)
        .get(`/api/v1/admin/settlements/${id}`)
        .set('Authorization', admin.auth);
      expect(one.body.data).toMatchObject({ id, worker: { id: workerA.workerId } });

      const res = await review(id, { decision: 'VERIFIED' });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('VERIFIED');
      expect(res.body.data.verifiedAt).not.toBeNull();
      const rows = await prisma.commission.findMany({ where: { id: { in: [c.a1, c.a2] } } });
      expect(rows.map((row) => row.status)).toEqual(['PAID', 'PAID']);
      expect(
        await prisma.auditLog.count({
          where: { action: 'SETTLEMENT_VERIFIED', actorId: admin.id },
        }),
      ).toBe(1);

      const again = await review(id, { decision: 'REJECTED', note: 'ভুল' });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('SETTLEMENT_ALREADY_REVIEWED');
    });

    it('rejects with a reason: commissions stay DUE and can be sent again, same TrxID too', async () => {
      const { id } = (await submit(workerA.auth, body())).body.data;
      expect((await review(id, { decision: 'REJECTED' })).status).toBe(400);
      const res = await review(id, { decision: 'REJECTED', note: 'TrxID মেলেনি' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'REJECTED', note: 'TrxID মেলেনি' });
      const rows = await prisma.commission.findMany({ where: { id: { in: [c.a1, c.a2] } } });
      expect(rows.map((row) => row.status)).toEqual(['DUE', 'DUE']);

      const resent = await submit(workerA.auth, body());
      expect(resent.status).toBe(201);
      const mine = await request(app)
        .get('/api/v1/commissions/settlements')
        .set('Authorization', workerA.auth);
      expect(mine.body.data.map((row: { status: string }) => row.status)).toEqual([
        'PENDING',
        'REJECTED',
      ]);
    });

    it('returns 404 for an unknown settlement and 403 to a worker', async () => {
      expect((await review(randomUUID(), { decision: 'VERIFIED' })).status).toBe(404);
      const missing = (auth: string) =>
        request(app).get(`/api/v1/admin/settlements/${randomUUID()}`).set('Authorization', auth);
      expect((await missing(admin.auth)).status).toBe(404);
      expect((await missing(workerA.auth)).status).toBe(403);
      const res = await request(app)
        .get('/api/v1/admin/settlements')
        .set('Authorization', workerA.auth);
      expect(res.status).toBe(403);
    });
  });

  describe('payment accounts', () => {
    it('lets the admin set them and every signed-in user read them', async () => {
      const accounts = {
        BKASH: { number: '01700000998', type: 'PERSONAL' },
        BANK_TRANSFER: {
          bankName: 'পরীক্ষা ব্যাংক',
          branch: 'ফুলবাড়িয়া',
          accountName: 'Mistri 24/7',
          accountNumber: '0000000000',
        },
      };
      const put = await request(app)
        .put('/api/v1/admin/settings/payment-accounts')
        .set('Authorization', admin.auth)
        .send(accounts);
      expect(put.status).toBe(200);
      expect(put.body.data.BKASH.number).toBe('+8801700000998');

      const read = await request(app)
        .get('/api/v1/payment-accounts')
        .set('Authorization', workerA.auth);
      expect(read.status).toBe(200);
      expect(read.body.data).toEqual(put.body.data);
      expect(await prisma.auditLog.count({ where: { action: 'SETTING_UPDATED' } })).toBe(1);

      expect((await request(app).get('/api/v1/payment-accounts')).status).toBe(401);
      const asWorker = await request(app)
        .put('/api/v1/admin/settings/payment-accounts')
        .set('Authorization', workerA.auth)
        .send(accounts);
      expect(asWorker.status).toBe(403);
    });
  });
});
