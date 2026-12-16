import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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
const nid = createNidCrypto({ encryptionKey: randomBytes(32), hashKey: randomBytes(32) });

describe.skipIf(!testDatabaseUrl)('workers: own profile (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let engineerSkillId: number;
  let areaId: number;
  let customer: { id: string; auth: string };
  // Fake Cloudinary: an uploaded file is an image unless its key is in videoKeys.
  const videoKeys = new Set<string>();
  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async (publicId, { resourceType }) => {
      const isVideo = videoKeys.has(publicId.replace(/^mistri-test\//, ''));
      if ((resourceType === 'video') !== isVideo) return null;
      return isVideo ? { bytes: 1_000_000, format: 'mp4' } : { bytes: 100_000, format: 'jpg' };
    }),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({
        data: { slug: `test-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'Plumber' },
      })
    ).id;
    engineerSkillId = (
      await prisma.skill.create({
        data: {
          slug: `test-eng-${TAG}`,
          nameBn: 'সিভিল ইঞ্জিনিয়ার',
          nameEn: 'Civil Engineer',
          group: 'ENGINEER',
        },
      })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' } })).id;
  });
  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.skill.delete({ where: { id: engineerSkillId } });
    await prisma.area.delete({ where: { id: areaId } });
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
      nid,
    });
    customer = await createUser('+8801700000021', 'CUSTOMER');
  });
  afterEach(async () => {
    await resetAuthTables(prisma);
  });

  async function createUser(phone: string, role: 'CUSTOMER' | 'ADMIN') {
    const user = await prisma.user.create({ data: { phone, name: 'রহিম মিয়া', role } });
    // The token's role does not matter: authenticate() reads the role from the database.
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  const key = (prefix: string, userId: string) => `${prefix}/${userId}/${randomUUID()}`;

  function applyBody(userId: string, extra: Record<string, unknown> = {}) {
    return {
      nidNumber: '১২৩৪-৫৬৭-৮৯০', // Bangla digits and dashes are normalised
      nidFrontKey: key('nid', userId),
      nidBackKey: key('nid', userId),
      skillIds: [skillId],
      areaIds: [areaId],
      experienceYears: 5,
      dailyRate: 80_000,
      bio: 'পাইপ আর ট্যাপের কাজ',
      ...extra,
    };
  }

  const apply = (auth: string, body: object) =>
    request(app).post('/api/v1/workers/apply').set('Authorization', auth).send(body);

  describe('POST /workers/apply', () => {
    it('turns a customer into a pending worker with the NID encrypted', async () => {
      const res = await apply(customer.auth, applyBody(customer.id));
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        status: 'PENDING_VERIFICATION',
        workerCode: null,
        approvedAt: null,
        availability: 'OFFLINE',
        experienceYears: 5,
        dailyRate: 80_000,
        skills: [{ id: skillId, slug: `test-${TAG}` }],
        areas: [{ id: areaId }],
        portfolio: [],
      });
      expect(JSON.stringify(res.body)).not.toContain(NID);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.role).toBe('WORKER');
      const worker = await prisma.worker.findUniqueOrThrow({ where: { userId: customer.id } });
      expect(worker.nidNumberEnc).not.toContain(NID);
      expect(nid.decrypt(worker.nidNumberEnc)).toBe(NID);
      expect(worker.nidNumberHash).toBe(nid.hash(NID));
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'WORKER_APPLIED' } });
      expect(JSON.stringify(log)).not.toContain(NID);
    });

    it('returns 409 for a second application and for an NID already registered', async () => {
      expect((await apply(customer.auth, applyBody(customer.id))).status).toBe(201);
      const again = await apply(customer.auth, applyBody(customer.id));
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('WORKER_ALREADY_APPLIED');

      const other = await createUser('+8801700000022', 'CUSTOMER');
      const sameNid = await apply(other.auth, applyBody(other.id));
      expect(sameNid.status).toBe(409);
      expect(sameNid.body.error.code).toBe('NID_ALREADY_REGISTERED');
    });

    it("refuses another user's NID upload, an unknown skill and a bad NID number", async () => {
      const other = await createUser('+8801700000022', 'CUSTOMER');
      const stolen = await apply(
        customer.auth,
        applyBody(customer.id, { nidFrontKey: key('nid', other.id) }),
      );
      expect(stolen.status).toBe(400);
      expect(stolen.body.error.details[0].path).toBe('body.nidFrontKey');

      const skill = await apply(customer.auth, applyBody(customer.id, { skillIds: [999999999] }));
      expect(skill.status).toBe(400);
      expect(skill.body.error.details[0].path).toBe('body.skillIds');

      const badNid = await apply(customer.auth, applyBody(customer.id, { nidNumber: '12345' }));
      expect(badNid.status).toBe(400);
      expect(await prisma.worker.count()).toBe(0);
    });

    it('lets a rejected worker re-apply and deletes the replaced NID images', async () => {
      const first = applyBody(customer.id);
      expect((await apply(customer.auth, first)).status).toBe(201);
      await prisma.worker.update({
        where: { userId: customer.id },
        data: { status: 'REJECTED', rejectionReason: 'ছবি ঝাপসা' },
      });

      const res = await apply(customer.auth, applyBody(customer.id));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        status: 'PENDING_VERIFICATION',
        rejectionReason: null,
      });
      expect(cloudinaryAdmin.destroy).toHaveBeenCalledWith(`mistri-test/${first.nidFrontKey}`, {
        resourceType: 'image',
        type: 'authenticated',
      });
    });

    it('returns 403 for an admin and 401 without a token', async () => {
      const admin = await createUser('+8801700000023', 'ADMIN');
      expect((await apply(admin.auth, applyBody(admin.id))).status).toBe(403);
      expect((await request(app).post('/api/v1/workers/apply').send({})).status).toBe(401);
    });
  });

  describe('own profile', () => {
    beforeEach(async () => {
      expect((await apply(customer.auth, applyBody(customer.id))).status).toBe(201);
    });
    const me = (path = '') => `/api/v1/workers/me${path}`;

    it('edits the profile without a new review', async () => {
      const res = await request(app)
        .patch(me())
        .set('Authorization', customer.auth)
        .send({ bio: '', dailyRate: null, experienceYears: 6 });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        bio: null,
        dailyRate: null,
        experienceYears: 6,
        status: 'PENDING_VERIFICATION',
      });
    });

    it('changes availability only once approved', async () => {
      const pending = await request(app)
        .patch(me('/availability'))
        .set('Authorization', customer.auth)
        .send({ availability: 'ONLINE' });
      expect(pending.status).toBe(403);
      expect(pending.body.error.code).toBe('WORKER_NOT_APPROVED');

      await prisma.worker.update({ where: { userId: customer.id }, data: { status: 'APPROVED' } });
      const approved = await request(app)
        .patch(me('/availability'))
        .set('Authorization', customer.auth)
        .send({ availability: 'ONLINE' });
      expect(approved.status).toBe(200);
      expect(approved.body.data.availability).toBe('ONLINE');
    });

    it('adds and deletes portfolio items, checking the media type', async () => {
      const video = key('portfolio', customer.id);
      videoKeys.add(video);
      const wrongType = await request(app)
        .post(me('/portfolio'))
        .set('Authorization', customer.auth)
        .send({ mediaKey: video, mediaType: 'IMAGE' });
      expect(wrongType.status).toBe(400);
      expect(wrongType.body.error.details[0].path).toBe('body.mediaType');

      const added = await request(app)
        .post(me('/portfolio'))
        .set('Authorization', customer.auth)
        .send({ mediaKey: video, mediaType: 'VIDEO', caption: 'বাথরুমের কাজ' });
      expect(added.status).toBe(201);
      expect(added.body.data.url).toBe(
        `https://res.cloudinary.com/demo-cloud/video/upload/mistri-test/${video}`,
      );

      const profile = await request(app).get(me()).set('Authorization', customer.auth);
      expect(profile.body.data.portfolio).toHaveLength(1);

      const removed = await request(app)
        .delete(me(`/portfolio/${added.body.data.id}`))
        .set('Authorization', customer.auth);
      expect(removed.status).toBe(204);
      expect(cloudinaryAdmin.destroy).toHaveBeenCalledWith(`mistri-test/${video}`, {
        resourceType: 'video',
        type: 'upload',
      });
      const missing = await request(app)
        .delete(me(`/portfolio/${added.body.data.id}`))
        .set('Authorization', customer.auth);
      expect(missing.status).toBe(404);
    });

    it('returns 403 to a customer', async () => {
      const other = await createUser('+8801700000022', 'CUSTOMER');
      expect((await request(app).get(me()).set('Authorization', other.auth)).status).toBe(403);
    });
  });

  describe('engineers (decision 0008)', () => {
    const engineer = (userId: string, extra: Record<string, unknown> = {}) => ({
      degree: 'BSc in Civil Engineering',
      institution: 'CUET',
      passingYear: 2015,
      consultationFee: 150_000,
      certificateKey: key('certificate', userId),
      ...extra,
    });

    it('needs the details and the certificate for an engineer skill, and refuses them otherwise', async () => {
      const missing = await apply(
        customer.auth,
        applyBody(customer.id, { skillIds: [engineerSkillId] }),
      );
      expect(missing.status).toBe(400);
      expect(missing.body.error.details[0].path).toBe('body.engineer');

      const extra = await apply(
        customer.auth,
        applyBody(customer.id, { engineer: engineer(customer.id) }),
      );
      expect(extra.status).toBe(400);
      expect(extra.body.error.details[0].path).toBe('body.engineer');

      const someoneElses = await apply(
        customer.auth,
        applyBody(customer.id, {
          skillIds: [engineerSkillId],
          engineer: engineer(customer.id, { certificateKey: key('certificate', randomUUID()) }),
        }),
      );
      expect(someoneElses.status).toBe(400);
      expect(someoneElses.body.error.details[0].path).toBe('body.engineer.certificateKey');
    });

    it('saves the engineer, shows the degree but never the certificate, and lets the admin view it', async () => {
      const details = engineer(customer.id);
      const res = await apply(
        customer.auth,
        applyBody(customer.id, { skillIds: [skillId, engineerSkillId], engineer: details }),
      );
      expect(res.status).toBe(201);
      expect(res.body.data.engineer).toEqual({
        degree: 'BSc in Civil Engineering',
        institution: 'CUET',
        passingYear: 2015,
        membershipNo: null,
        consultationFee: 150_000,
      });
      expect(JSON.stringify(res.body)).not.toContain(details.certificateKey);

      const edited = await request(app)
        .patch('/api/v1/workers/me')
        .set('Authorization', customer.auth)
        .send({ engineer: { consultationFee: 200_000, membershipNo: 'IEB-123' } });
      expect(edited.status).toBe(200);
      expect(edited.body.data.engineer).toMatchObject({
        consultationFee: 200_000,
        membershipNo: 'IEB-123',
        degree: 'BSc in Civil Engineering',
      });

      const admin = await createUser('+8801700000023', 'ADMIN');
      const view = await request(app)
        .get(`/api/v1/admin/workers/${res.body.data.id}/certificate`)
        .set('Authorization', admin.auth);
      expect(view.status).toBe(200);
      expect(view.headers['cache-control']).toBe('no-store');
      expect(view.body.data.url).toMatch(/^https:\/\/api\.cloudinary\.com\//);
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'WORKER_CERTIFICATE_VIEWED', entityId: res.body.data.id },
      });
      expect(audit?.actorId).toBe(admin.id);
      const asWorker = await request(app)
        .get(`/api/v1/admin/workers/${res.body.data.id}/certificate`)
        .set('Authorization', customer.auth);
      expect(asWorker.status).toBe(403);
    });

    it('cannot become an engineer by editing the profile (the certificate needs an application)', async () => {
      const res = await apply(customer.auth, applyBody(customer.id));
      expect(res.status).toBe(201);
      const edited = await request(app)
        .patch('/api/v1/workers/me')
        .set('Authorization', customer.auth)
        .send({ skillIds: [engineerSkillId] });
      expect(edited.status).toBe(400);
      expect(edited.body.error.details[0].path).toBe('body.skillIds');

      const admin = await createUser('+8801700000024', 'ADMIN');
      const none = await request(app)
        .get(`/api/v1/admin/workers/${res.body.data.id}/certificate`)
        .set('Authorization', admin.auth);
      expect(none.status).toBe(404);
    });
  });
});
