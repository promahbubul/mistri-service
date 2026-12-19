import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createPushSender } from '../../lib/push.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

import { createNotifier } from './notifier.ts';

// Made-up Expo tokens (AGENTS.md hard rule 3).
const token = (n: number) => `ExponentPushToken[test${String(n).padStart(18, '0')}]`;

describe.skipIf(!testDatabaseUrl)('notifications and push tokens (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  type Account = { id: string; auth: string };
  let alice: Account;
  let bob: Account;
  let admin: Account;
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name: string) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700000${String(800 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
    const { token: jwt } = await signAccessToken(
      { userId: user.id, role },
      testEnv.JWT_ACCESS_SECRET,
    );
    return { id: user.id, auth: `Bearer ${jwt}` };
  }

  async function addNotification(userId: string, at: Date, readAt: Date | null = null) {
    return prisma.notification.create({
      data: {
        userId,
        type: 'BOOKING_ASSIGNED',
        title: 'নতুন কাজ',
        body: 'আপনাকে একটা বুকিং দেওয়া হয়েছে।',
        data: { bookingId: randomUUID() },
        createdAt: at,
        readAt,
      },
    });
  }

  beforeAll(() => {
    prisma = createTestPrisma();
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    alice = await createUser('CUSTOMER', 'আলিয়া বেগম');
    bob = await createUser('WORKER', 'করিম উদ্দিন');
    admin = await createUser('ADMIN', 'অ্যাডমিন');
  });

  describe('POST /admin/notifications', () => {
    const body = { audience: 'WORKER', title: 'অফিস বন্ধ', message: 'শুক্রবার অফিস বন্ধ থাকবে।' };
    const send = (auth: string, data: object) =>
      request(app).post('/api/v1/admin/notifications').set('Authorization', auth).send(data);

    it('reaches every active user of the audience, and is audited', async () => {
      const toWorkers = await send(admin.auth, body);
      expect(toWorkers.status).toBe(201);
      expect(toWorkers.body.data).toEqual({ recipients: 1 });
      const mine = await request(app).get('/api/v1/notifications').set('Authorization', bob.auth);
      expect(mine.body.data).toMatchObject([
        { type: 'ANNOUNCEMENT', title: body.title, body: body.message, data: null },
      ]);

      await prisma.user.update({ where: { id: bob.id }, data: { status: 'BLOCKED' } });
      const toAll = await send(admin.auth, { ...body, audience: 'ALL' });
      expect(toAll.body.data).toEqual({ recipients: 1 });
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'NOTIFICATION_SENT', entityId: 'ALL' },
      });
      expect(log.after).toMatchObject({ recipients: 1, title: body.title });
    });

    it('needs a text and an admin', async () => {
      expect((await send(admin.auth, { ...body, message: ' ' })).status).toBe(400);
      expect((await send(admin.auth, { ...body, audience: 'ADMIN' })).status).toBe(400);
      expect((await send(alice.auth, body)).status).toBe(403);
      await prisma.user.update({ where: { id: admin.id }, data: { role: 'MANAGER' } });
      const { token } = await signAccessToken(
        { userId: admin.id, role: 'MANAGER' },
        testEnv.JWT_ACCESS_SECRET,
      );
      expect((await send(`Bearer ${token}`, body)).status).toBe(403);
    });
  });

  describe('GET /notifications', () => {
    it('lists only my notifications, newest first, with cursor and unread count', async () => {
      const base = Date.now();
      const oldest = await addNotification(alice.id, new Date(base - 3000), new Date());
      const middle = await addNotification(alice.id, new Date(base - 2000));
      const newest = await addNotification(alice.id, new Date(base - 1000));
      await addNotification(bob.id, new Date(base));

      const first = await request(app)
        .get('/api/v1/notifications?limit=2')
        .set('Authorization', alice.auth);
      expect(first.status).toBe(200);
      expect(first.body.data.map((n: { id: string }) => n.id)).toEqual([newest.id, middle.id]);
      expect(first.body.meta.unreadCount).toBe(2);
      expect(first.body.data[0]).toMatchObject({
        type: 'BOOKING_ASSIGNED',
        title: 'নতুন কাজ',
        readAt: null,
      });
      expect(first.body.data[0].data.bookingId).toEqual(expect.any(String));

      const second = await request(app)
        .get(`/api/v1/notifications?limit=2&cursor=${first.body.meta.nextCursor}`)
        .set('Authorization', alice.auth);
      expect(second.body.data.map((n: { id: string }) => n.id)).toEqual([oldest.id]);
      expect(second.body.meta.nextCursor).toBeNull();
    });

    it('filters unreadOnly=true and treats unreadOnly=false as all', async () => {
      await addNotification(alice.id, new Date(Date.now() - 1000), new Date());
      await addNotification(alice.id, new Date());

      const onlyUnread = await request(app)
        .get('/api/v1/notifications?unreadOnly=true')
        .set('Authorization', alice.auth);
      expect(onlyUnread.body.data).toHaveLength(1);
      const all = await request(app)
        .get('/api/v1/notifications?unreadOnly=false')
        .set('Authorization', alice.auth);
      expect(all.body.data).toHaveLength(2);
    });

    it('rejects a bad query and an anonymous caller', async () => {
      const bad = await request(app)
        .get('/api/v1/notifications?unreadOnly=yes')
        .set('Authorization', alice.auth);
      expect(bad.status).toBe(400);
      expect(bad.body.error.details[0].path).toBe('query.unreadOnly');

      const anonymous = await request(app).get('/api/v1/notifications');
      expect(anonymous.status).toBe(401);
    });
  });

  describe('unread count and marking read', () => {
    it('counts, marks one, keeps the first readAt, and 404s on others', async () => {
      const mine = await addNotification(alice.id, new Date());
      await addNotification(alice.id, new Date());
      const theirs = await addNotification(bob.id, new Date());

      const count = await request(app)
        .get('/api/v1/notifications/unread-count')
        .set('Authorization', alice.auth);
      expect(count.body).toEqual({ data: { count: 2 } });

      const read = await request(app)
        .post(`/api/v1/notifications/${mine.id}/read`)
        .set('Authorization', alice.auth);
      expect(read.status).toBe(200);
      expect(read.body.data.readAt).toEqual(expect.any(String));

      const again = await request(app)
        .post(`/api/v1/notifications/${mine.id}/read`)
        .set('Authorization', alice.auth);
      expect(again.body.data.readAt).toBe(read.body.data.readAt);

      const other = await request(app)
        .post(`/api/v1/notifications/${theirs.id}/read`)
        .set('Authorization', alice.auth);
      expect(other.status).toBe(404);
      expect(other.body.error.code).toBe('NOT_FOUND');

      const badId = await request(app)
        .post('/api/v1/notifications/not-an-id/read')
        .set('Authorization', alice.auth);
      expect(badId.status).toBe(400);
    });

    it('read-all marks only mine', async () => {
      await addNotification(alice.id, new Date());
      await addNotification(alice.id, new Date());
      await addNotification(bob.id, new Date());

      const result = await request(app)
        .post('/api/v1/notifications/read-all')
        .set('Authorization', alice.auth);
      expect(result.body).toEqual({ data: { updated: 2 } });
      expect(await prisma.notification.count({ where: { userId: bob.id, readAt: null } })).toBe(1);
    });
  });

  describe('push tokens', () => {
    const register = (auth: string, value: string) =>
      request(app)
        .post('/api/v1/push-tokens')
        .set('Authorization', auth)
        .send({ token: value, platform: 'ANDROID' });

    it('saves a token, moves it to a new owner, and keeps the newest 5', async () => {
      expect((await register(alice.auth, token(1))).status).toBe(204);
      expect((await register(bob.auth, token(1))).status).toBe(204);
      const moved = await prisma.pushToken.findUniqueOrThrow({ where: { token: token(1) } });
      expect(moved.userId).toBe(bob.id);

      for (let n = 2; n <= 6; n += 1) {
        await register(bob.auth, token(n));
      }
      const kept = await prisma.pushToken.findMany({ where: { userId: bob.id } });
      expect(kept).toHaveLength(5);
      expect(kept.map((row) => row.token)).not.toContain(token(1));
    });

    it('rejects a token that is not an Expo token', async () => {
      const response = await register(alice.auth, 'not-a-token');
      expect(response.status).toBe(400);
      expect(response.body.error.details[0].path).toBe('body.token');
    });

    it('deletes only my own token', async () => {
      await register(alice.auth, token(1));
      await register(bob.auth, token(2));

      const notMine = await request(app)
        .delete(`/api/v1/push-tokens/${encodeURIComponent(token(2))}`)
        .set('Authorization', alice.auth);
      expect(notMine.status).toBe(204);
      expect(await prisma.pushToken.count({ where: { token: token(2) } })).toBe(1);

      const mine = await request(app)
        .delete(`/api/v1/push-tokens/${encodeURIComponent(token(1))}`)
        .set('Authorization', alice.auth);
      expect(mine.status).toBe(204);
      expect(await prisma.pushToken.count({ where: { token: token(1) } })).toBe(0);

      const anonymous = await request(app).delete(
        `/api/v1/push-tokens/${encodeURIComponent(token(1))}`,
      );
      expect(anonymous.status).toBe(401);
    });
  });

  describe('notifier', () => {
    function fakePush(tickets: (messages: ExpoPushMessage[]) => ExpoPushTicket[]) {
      const send = vi.fn(async (messages: ExpoPushMessage[]) => tickets(messages));
      const push = createPushSender({
        transport: { chunk: (messages) => [messages], send },
        logger: testLogger,
        retryDelayMs: 0,
      });
      return { push, send };
    }

    it('writes one row per recipient, skips the actor, and pushes after commit', async () => {
      const otherAdmin = await createUser('ADMIN', 'দ্বিতীয় অ্যাডমিন');
      await prisma.user.create({
        data: { phone: '+8801700000899', role: 'ADMIN', status: 'BLOCKED' },
      });
      await prisma.pushToken.create({
        data: { userId: otherAdmin.id, token: token(7), platform: 'ANDROID' },
      });
      await prisma.pushToken.create({
        data: { userId: alice.id, token: token(8), platform: 'IOS' },
      });
      const { push, send } = fakePush((messages) =>
        messages.map((m) =>
          m.to === token(8)
            ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok', id: 'r1' },
        ),
      );
      const notifier = createNotifier({ prisma, push, logger: testLogger });
      const bookingId = randomUUID();

      // BOOKING_CANCELLED goes to CUSTOMER, WORKER and ADMINS; the acting admin is left out.
      const created = await prisma.$transaction((tx) =>
        notifier.record(tx, {
          type: 'BOOKING_CANCELLED',
          params: { bookingNo: 'B26-000001', reason: 'গ্রাহক চাননি' },
          data: { bookingId },
          to: { customerId: alice.id, workerUserId: bob.id },
          actorId: admin.id,
        }),
      );

      expect(created.map((n) => n.userId).sort()).toEqual([alice.id, bob.id, otherAdmin.id].sort());
      const row = await prisma.notification.findFirstOrThrow({ where: { userId: alice.id } });
      expect(row.body).toContain('B26-000001');
      expect(row.data).toEqual({ bookingId });

      await notifier.dispatch(created);
      expect(send).toHaveBeenCalledTimes(1);
      const sent = send.mock.calls[0]?.[0] ?? [];
      expect(sent.map((m) => m.to).sort()).toEqual([token(7), token(8)].sort());
      expect(sent[0]?.data).toMatchObject({ type: 'BOOKING_CANCELLED', bookingId });
      // DeviceNotRegistered drops the token.
      expect(await prisma.pushToken.count({ where: { token: token(8) } })).toBe(0);
      expect(await prisma.pushToken.count({ where: { token: token(7) } })).toBe(1);
    });

    it('writes nothing when the transaction rolls back', async () => {
      const { push } = fakePush(() => []);
      const notifier = createNotifier({ prisma, push, logger: testLogger });
      await expect(
        prisma.$transaction(async (tx) => {
          await notifier.record(tx, { type: 'BOOKING_ACCEPTED', to: { customerId: alice.id } });
          throw new Error('rollback');
        }),
      ).rejects.toThrow('rollback');
      expect(await prisma.notification.count({ where: { userId: alice.id } })).toBe(0);
    });

    it('dispatch never throws when push fails', async () => {
      await prisma.pushToken.create({
        data: { userId: alice.id, token: token(9), platform: 'ANDROID' },
      });
      const push = createPushSender({
        transport: {
          chunk: (messages) => [messages],
          send: async () => {
            throw new Error('network down');
          },
        },
        logger: testLogger,
        retryDelayMs: 0,
      });
      const notifier = createNotifier({ prisma, push, logger: testLogger });
      const created = await prisma.$transaction((tx) =>
        notifier.record(tx, { type: 'BOOKING_ACCEPTED', to: { customerId: alice.id } }),
      );
      await expect(notifier.dispatch(created)).resolves.toBeUndefined();
      expect(await prisma.notification.count({ where: { userId: alice.id } })).toBe(1);
    });
  });
});
