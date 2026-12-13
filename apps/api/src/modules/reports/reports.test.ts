import { randomBytes, randomUUID } from 'node:crypto';

import type { Prisma, PrismaClient } from '../../db/index.ts';
import { REPORT_CONTENT_TYPES } from '../../contracts/index.ts';
import ExcelJS from 'exceljs';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import { AppError } from '../../shared/app-error.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

import { createReportsService } from './reports.service.ts';

const TAG = randomUUID().slice(0, 8);

describe('reports service', () => {
  it('refuses a report with more than 10,000 rows before reading them', async () => {
    const prisma = {
      booking: {
        count: async () => 10_001,
        findMany: async () => {
          throw new Error('must not read rows');
        },
      },
    } as unknown as PrismaClient;
    const service = createReportsService({ prisma });
    const error = await service
      .build('bookings', { from: '2026-01-01', to: '2026-12-31', format: 'xlsx' })
      .catch((err: unknown) => err);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 400, code: 'REPORT_TOO_LARGE' });
  });
});

describe.skipIf(!testDatabaseUrl)('GET /admin/reports/:type (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let plumbing: number;
  let areaId: number;
  type Account = { id: string; auth: string };
  let alice: Account;
  let admin: Account;
  let workerId: string;
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name: string) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700003${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}`, phone };
  }

  async function createWorker(name: string, extra: Partial<Prisma.WorkerUncheckedCreateInput>) {
    const user = await createUser('WORKER', name);
    const worker = await prisma.worker.create({
      data: {
        userId: user.id,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${user.id}/${randomUUID()}`,
        nidBackKey: `nid/${user.id}/${randomUUID()}`,
        ...extra,
      },
    });
    return { id: worker.id, phone: user.phone };
  }

  async function createBooking(extra: Partial<Prisma.BookingUncheckedCreateInput>) {
    counter += 1;
    return prisma.booking.create({
      data: {
        bookingNo: `R${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: alice.id,
        skillId: plumbing,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date('2026-11-15T04:00:00.000Z'),
        ...extra,
      },
    });
  }

  /** Download a report and open it with exceljs. */
  async function download(path: string, auth = admin.auth) {
    const response = await request(app)
      .get(`/api/v1${path}`)
      .set('Authorization', auth)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(response.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(response.body as Buffer).buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error('no sheet');
    const rows: ExcelJS.CellValue[][] = [];
    sheet.eachRow((row) => {
      rows.push((row.values as ExcelJS.CellValue[]).slice(1));
    });
    return { response, sheet, rows };
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    plumbing = (
      await prisma.skill.create({ data: { slug: `rp-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `রি ${TAG}`, type: 'UNION' } })).id;
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: plumbing } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  let workerPhone: string;

  beforeEach(async () => {
    await resetAuthTables(prisma);
    alice = await createUser('CUSTOMER', 'আলিয়া বেগম');
    admin = await createUser('ADMIN', 'অ্যাডমিন');
    const worker = await createWorker('করিম উদ্দিন', {
      workerCode: `M${TAG.slice(0, 6)}`,
      status: 'APPROVED',
      approvedAt: new Date('2026-11-05T06:00:00.000Z'),
      totalJobs: 3,
      avgRating: 4.5,
      skills: { create: [{ skillId: plumbing }] },
      areas: { create: [{ areaId }] },
    });
    workerId = worker.id;
    workerPhone = worker.phone;
    await createWorker('অপেক্ষমাণ', { status: 'PENDING_VERIFICATION' });

    // November (Dhaka): one confirmed job, its commission paid through a settlement.
    const paid = await createBooking({
      status: 'CONFIRMED',
      workerId,
      finalAmount: 150_000,
      createdAt: new Date('2026-11-10T04:00:00.000Z'),
      confirmedAt: new Date('2026-11-11T05:00:00.000Z'),
    });
    await prisma.payment.create({
      data: { bookingId: paid.id, amount: 150_000, method: 'BKASH', status: 'PAID' },
    });
    const settlement = await prisma.commissionSettlement.create({
      data: {
        workerId,
        amount: 15_000,
        method: 'BKASH',
        trxId: `T${TAG}`,
        senderAccount: '01700000999',
        status: 'VERIFIED',
      },
    });
    await prisma.commission.create({
      data: {
        bookingId: paid.id,
        workerId,
        rateBps: 1000,
        baseAmount: 150_000,
        amount: 15_000,
        status: 'PAID',
        settlementId: settlement.id,
        createdAt: new Date('2026-11-11T05:00:00.000Z'),
      },
    });
    await createBooking({ createdAt: new Date('2026-11-20T04:00:00.000Z') });
    // 19:00 UTC on 30 Nov is already 1 Dec in Dhaka.
    await createBooking({ createdAt: new Date('2026-11-30T19:00:00.000Z') });

    // December: one waived and one due commission.
    const waived = await createBooking({
      status: 'CONFIRMED',
      workerId,
      finalAmount: 50_000,
      createdAt: new Date('2026-12-04T04:00:00.000Z'),
      confirmedAt: new Date('2026-12-05T04:00:00.000Z'),
    });
    await prisma.commission.create({
      data: {
        bookingId: waived.id,
        workerId,
        rateBps: 1000,
        baseAmount: 50_000,
        amount: 5_000,
        status: 'WAIVED',
        createdAt: new Date('2026-12-05T04:00:00.000Z'),
      },
    });
    const due = await createBooking({
      status: 'CONFIRMED',
      workerId,
      finalAmount: 20_000,
      createdAt: new Date('2026-12-05T04:00:00.000Z'),
      confirmedAt: new Date('2026-12-06T04:00:00.000Z'),
    });
    await prisma.commission.create({
      data: {
        bookingId: due.id,
        workerId,
        rateBps: 1000,
        baseAmount: 20_000,
        amount: 2_000,
        createdAt: new Date('2026-12-06T04:00:00.000Z'),
      },
    });
  });

  it('downloads the bookings of the Dhaka days asked for', async () => {
    const { response, sheet, rows } = await download(
      '/admin/reports/bookings?from=2026-11-01&to=2026-11-30',
    );
    expect(response.headers['content-type']).toBe(REPORT_CONTENT_TYPES.xlsx);
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="mistri247-bookings-2026-11-01_2026-11-30.xlsx"',
    );
    expect(sheet.name).toBe('বুকিং');
    expect(rows[0]?.[0]).toBe('বুকিং নম্বর');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual([
      expect.stringMatching(/^R/),
      new Date('2026-11-10T10:00:00.000Z'),
      new Date('2026-11-15T10:00:00.000Z'),
      'গ্রাহক নিশ্চিত করেছেন',
      'প্লাম্বার',
      `রি ${TAG}`,
      'আলিয়া বেগম',
      `M${TAG.slice(0, 6)}`,
      'করিম উদ্দিন',
      1500,
      'বিকাশ',
    ]);
    // An unassigned booking leaves the worker, bill and payment cells empty.
    expect(rows[2]?.slice(7).filter((cell) => cell != null)).toEqual([]);
  });

  it('downloads the commissions with rate, status and TrxID', async () => {
    const { rows } = await download('/admin/reports/commissions?from=2026-11-01&to=2026-11-30');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual([
      expect.stringMatching(/^R/),
      new Date('2026-11-11T11:00:00.000Z'),
      `M${TAG.slice(0, 6)}`,
      'করিম উদ্দিন',
      1500,
      10,
      150,
      'পরিশোধিত',
      `T${TAG}`,
    ]);
  });

  it('downloads the workers approved in the range with their due commission', async () => {
    const { rows } = await download('/admin/reports/workers?from=2026-11-01&to=2026-11-30');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual([
      `M${TAG.slice(0, 6)}`,
      'করিম উদ্দিন',
      workerPhone.slice(3),
      'যাচাইকৃত',
      'প্লাম্বার',
      `রি ${TAG}`,
      3,
      4.5,
      20,
      new Date('2026-11-05T12:00:00.000Z'),
    ]);
  });

  it('downloads monthly earnings with every month in the range', async () => {
    const { rows } = await download('/admin/reports/earnings?from=2026-10-01&to=2026-12-31');
    expect(rows.slice(1)).toEqual([
      ['2026-10', 0, 0, 0, 0, 0, 0],
      ['2026-11', 1, 1500, 150, 150, 0, 0],
      ['2026-12', 2, 700, 20, 0, 50, 20],
    ]);
  });

  it('rejects a bad type or range, and non-admins', async () => {
    const badType = await request(app)
      .get('/api/v1/admin/reports/users?from=2026-11-01&to=2026-11-30')
      .set('Authorization', admin.auth);
    expect(badType.status).toBe(400);
    expect(badType.body.error.details[0].path).toBe('params.type');

    const badRange = await request(app)
      .get('/api/v1/admin/reports/bookings?from=2026-11-30&to=2026-11-01')
      .set('Authorization', admin.auth);
    expect(badRange.status).toBe(400);
    expect(badRange.body.error.details[0].path).toBe('query.to');

    const customer = await request(app)
      .get('/api/v1/admin/reports/bookings?from=2026-11-01&to=2026-11-30')
      .set('Authorization', alice.auth);
    expect(customer.status).toBe(403);
    expect(
      (await request(app).get('/api/v1/admin/reports/bookings?from=2026-11-01&to=2026-11-30'))
        .status,
    ).toBe(401);
  });
});
