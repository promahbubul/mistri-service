import { randomBytes, randomUUID } from 'node:crypto';

import { Prisma, type PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { createStorage } from '../../lib/storage.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);

describe.skipIf(!testDatabaseUrl)('workers: public search (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let otherSkillId: number;
  let unionId: number;
  let wardId: number;
  // Approved and public, by rating: best (4.9), good (4.5, ward only), fresh (0, online).
  const w: Record<'best' | 'good' | 'fresh' | 'pending' | 'blocked', string> = {
    best: '',
    good: '',
    fresh: '',
    pending: '',
    blocked: '',
  };
  let phoneCounter = 0;

  async function createWorker(opts: {
    name: string;
    status?: 'APPROVED' | 'PENDING_VERIFICATION';
    userStatus?: 'ACTIVE' | 'BLOCKED';
    avgRating?: string;
    totalJobs?: number;
    experienceYears?: number;
    availability?: 'ONLINE' | 'OFFLINE';
    skills?: number[];
    areas?: number[];
  }) {
    phoneCounter += 1;
    const user = await prisma.user.create({
      data: {
        // Made-up test numbers (AGENTS.md hard rule 3).
        phone: `+88017000001${String(phoneCounter).padStart(2, '0')}`,
        name: opts.name,
        role: 'WORKER',
        status: opts.userStatus ?? 'ACTIVE',
      },
    });
    const approved = (opts.status ?? 'APPROVED') === 'APPROVED';
    const worker = await prisma.worker.create({
      data: {
        userId: user.id,
        workerCode: approved ? `T${TAG.slice(0, 4)}-${phoneCounter}` : null,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${user.id}/${randomUUID()}`,
        nidBackKey: `nid/${user.id}/${randomUUID()}`,
        status: opts.status ?? 'APPROVED',
        approvedAt: approved ? new Date() : null,
        availability: opts.availability ?? 'OFFLINE',
        avgRating: new Prisma.Decimal(opts.avgRating ?? '0'),
        totalJobs: opts.totalJobs ?? 0,
        experienceYears: opts.experienceYears ?? 0,
        skills: { create: (opts.skills ?? [skillId]).map((id) => ({ skillId: id })) },
        areas: { create: (opts.areas ?? [unionId]).map((id) => ({ areaId: id })) },
      },
    });
    return worker.id;
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetAuthTables(prisma);
    skillId = (
      await prisma.skill.create({
        data: { slug: `test-${TAG}`, nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'Electrician' },
      })
    ).id;
    otherSkillId = (
      await prisma.skill.create({
        data: { slug: `test2-${TAG}`, nameBn: 'রাজমিস্ত্রী', nameEn: 'Mason' },
      })
    ).id;
    unionId = (await prisma.area.create({ data: { nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' } })).id;
    wardId = (
      await prisma.area.create({
        data: { nameBn: `ওয়ার্ড ${TAG}`, type: 'WARD', parentId: unionId },
      })
    ).id;

    w.best = await createWorker({
      name: 'করিম উদ্দিন',
      avgRating: '4.9',
      totalJobs: 10,
      experienceYears: 3,
    });
    w.good = await createWorker({
      name: 'জামাল হোসেন',
      avgRating: '4.5',
      totalJobs: 30,
      experienceYears: 12,
      areas: [wardId],
      skills: [skillId, otherSkillId],
    });
    w.fresh = await createWorker({ name: 'নতুন মিস্ত্রী', availability: 'ONLINE' });
    w.pending = await createWorker({ name: 'অপেক্ষায়', status: 'PENDING_VERIFICATION' });
    w.blocked = await createWorker({ name: 'বন্ধ', avgRating: '5', userStatus: 'BLOCKED' });

    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage({
        cloudName: 'demo-cloud',
        apiKey: '1',
        apiSecret: 'test-secret',
        folder: 'mistri-test',
      }),
    });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.deleteMany({ where: { id: { in: [skillId, otherSkillId] } } });
    await prisma.area.delete({ where: { id: wardId } });
    await prisma.area.delete({ where: { id: unionId } });
    await prisma.$disconnect();
  });

  const search = (query: Record<string, string | number> = {}) =>
    request(app)
      .get('/api/v1/workers')
      .query({ skill: skillId, ...query });

  describe('GET /workers', () => {
    it('lists only approved, active workers by rating, without phone or NID', async () => {
      const res = await search();
      expect(res.status).toBe(200);
      expect(res.body.data.map((c: { id: string }) => c.id)).toEqual([w.best, w.good, w.fresh]);
      expect(res.body.meta).toEqual({ nextCursor: null });
      expect(res.body.data[0]).toMatchObject({
        name: 'করিম উদ্দিন',
        avgRating: 4.9,
        skills: [{ id: skillId }],
        areas: [{ id: unionId }],
      });
      const body = JSON.stringify(res.body);
      expect(body).not.toContain('+880');
      expect(body).not.toContain('nid');
    });

    it('sorts by jobs and experience', async () => {
      const jobs = await search({ sort: 'jobs' });
      expect(jobs.body.data.map((c: { id: string }) => c.id)).toEqual([w.good, w.best, w.fresh]);
      const exp = await search({ sort: 'experience' });
      expect(exp.body.data[0].id).toBe(w.good);
    });

    it('pages with a cursor and refuses a cursor from another sort or garbage', async () => {
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const res: request.Response = await search({ limit: 1, ...(cursor ? { cursor } : {}) });
        expect(res.status).toBe(200);
        expect(res.body.data.length).toBeLessThanOrEqual(1);
        seen.push(...res.body.data.map((c: { id: string }) => c.id));
        cursor = res.body.meta.nextCursor;
      } while (cursor);
      expect(seen).toEqual([w.best, w.good, w.fresh]);

      const first = await search({ limit: 1 });
      const otherSort = await search({ sort: 'jobs', cursor: first.body.meta.nextCursor });
      expect(otherSort.status).toBe(400);
      expect(otherSort.body.error.details[0].path).toBe('query.cursor');
      expect((await search({ cursor: 'garbage' })).status).toBe(400);
    });

    it('filters by area (sub-areas included), skill and online', async () => {
      const union = await search({ area: unionId });
      expect(union.body.data.map((c: { id: string }) => c.id)).toEqual([w.best, w.good, w.fresh]);
      const ward = await search({ area: wardId });
      expect(ward.body.data.map((c: { id: string }) => c.id)).toEqual([w.good]);
      const mason = await search({ skill: otherSkillId });
      expect(mason.body.data.map((c: { id: string }) => c.id)).toEqual([w.good]);
      const online = await search({ online: 'true' });
      expect(online.body.data.map((c: { id: string }) => c.id)).toEqual([w.fresh]);
      const offline = await search({ online: 'false' });
      expect(offline.body.data.map((c: { id: string }) => c.id)).toEqual([w.best, w.good]);
    });

    it('returns 400 for a bad query', async () => {
      const res = await search({ sort: 'cheapest', limit: 500 });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /workers/:id', () => {
    it('shows an approved worker and hides pending, blocked and unknown ones', async () => {
      const res = await request(app).get(`/api/v1/workers/${w.best}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: w.best, portfolio: [], bio: null });
      expect(JSON.stringify(res.body)).not.toContain('+880');

      for (const id of [w.pending, w.blocked, randomUUID()]) {
        const hidden = await request(app).get(`/api/v1/workers/${id}`);
        expect(hidden.status).toBe(404);
      }
      expect((await request(app).get('/api/v1/workers/not-an-id')).status).toBe(400);
    });
  });

  describe('GET /workers/:id/reviews', () => {
    beforeAll(async () => {
      const customer = await prisma.user.create({
        data: { phone: '+8801700000199', name: 'রহিম মিয়া সরকার', role: 'CUSTOMER' },
      });
      const ratings = [5, 4, 5];
      for (const [i, rating] of ratings.entries()) {
        const booking = await prisma.booking.create({
          data: {
            bookingNo: `T${TAG}-${i}`,
            customerId: customer.id,
            workerId: w.best,
            skillId,
            areaId: unionId,
            address: 'পরীক্ষার ঠিকানা',
            description: 'পরীক্ষার কাজ',
            scheduledAt: new Date(),
            status: 'CONFIRMED',
          },
        });
        await prisma.review.create({
          data: {
            bookingId: booking.id,
            customerId: customer.id,
            workerId: w.best,
            rating,
            comment: i === 2 ? 'খুব ভালো কাজ' : null,
            createdAt: new Date(Date.UTC(2026, 0, 1 + i)),
          },
        });
      }
      // The review endpoint (Phase F) keeps this counter; here it is set by hand.
      await prisma.worker.update({ where: { id: w.best }, data: { ratingCount: ratings.length } });
    });

    it('lists reviews newest first with the first name only and the star breakdown', async () => {
      const res = await request(app).get(`/api/v1/workers/${w.best}/reviews`);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(3);
      expect(res.body.data[0]).toMatchObject({
        rating: 5,
        comment: 'খুব ভালো কাজ',
        customerName: 'রহিম',
      });
      expect(JSON.stringify(res.body)).not.toContain('+880');
      expect(res.body.meta).toEqual({
        nextCursor: null,
        avgRating: 4.9,
        ratingCount: 3,
        breakdown: { '5': 2, '4': 1, '3': 0, '2': 0, '1': 0 },
      });
    });

    it('pages with a cursor', async () => {
      const first = await request(app).get(`/api/v1/workers/${w.best}/reviews`).query({ limit: 2 });
      expect(first.body.data.map((r: { rating: number }) => r.rating)).toEqual([5, 4]);
      const second = await request(app)
        .get(`/api/v1/workers/${w.best}/reviews`)
        .query({ limit: 2, cursor: first.body.meta.nextCursor });
      expect(second.body.data.map((r: { rating: number }) => r.rating)).toEqual([5]);
      expect(second.body.meta.nextCursor).toBeNull();
    });

    it('returns 404 for a worker who is not public', async () => {
      const res = await request(app).get(`/api/v1/workers/${w.pending}/reviews`);
      expect(res.status).toBe(404);
    });
  });
});
