import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  PUSH_TOKENS_MAX_PER_USER,
  idSchema,
  notificationDataSchema,
  notificationTypeSchema,
  type AnnouncementResult,
  type ListNotificationsQuery,
  type MarkAllReadResult,
  type Notification,
  type NotificationsResponse,
  type RegisterPushTokenBody,
  type SendAnnouncementBody,
  type UnreadCount,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

import type { Notifier } from './notifier.ts';

export interface NotificationsServiceDeps {
  prisma: PrismaClient;
  notifier: Pick<Notifier, 'announce' | 'dispatch'>;
}

const notFound = () => new AppError(404, 'NOT_FOUND', 'নোটিফিকেশন পাওয়া যায়নি');

const NEWEST_FIRST: Prisma.NotificationOrderByWithRelationInput[] = [
  { createdAt: 'desc' },
  { id: 'desc' },
];
const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

type NotificationRow = Prisma.NotificationGetPayload<object>;

function toNotification(row: NotificationRow): Notification {
  const data = notificationDataSchema.safeParse(row.data);
  return {
    id: row.id,
    type: notificationTypeSchema.parse(row.type),
    title: row.title,
    body: row.body,
    data: row.data !== null && data.success ? data.data : null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createNotificationsService({ prisma, notifier }: NotificationsServiceDeps) {
  const unread = (userId: string) => prisma.notification.count({ where: { userId, readAt: null } });

  return {
    /** The caller's notifications, newest first; meta carries the unread count for the badge. */
    async list(userId: string, query: ListNotificationsQuery): Promise<NotificationsResponse> {
      const decoded = decodeCursor(query.cursor, cursorSchema);
      const and: Prisma.NotificationWhereInput[] = [{ userId }];
      if (query.unreadOnly) and.push({ readAt: null });
      if (decoded) {
        const at = new Date(decoded.t);
        and.push({ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: decoded.id } }] });
      }
      const [rows, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where: { AND: and },
          orderBy: NEWEST_FIRST,
          take: query.limit + 1,
        }),
        unread(userId),
      ]);
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return {
        data: page.items.map(toNotification),
        meta: { nextCursor: page.nextCursor, unreadCount },
      };
    },

    /** POST /admin/notifications: a notice from the office to every active user of the audience. */
    async announce(
      adminId: string,
      { audience, title, message }: SendAnnouncementBody,
      meta: RequestMeta,
    ): Promise<AnnouncementResult> {
      const users = await prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          role: audience === 'ALL' ? { in: ['CUSTOMER', 'WORKER'] } : audience,
        },
        select: { id: true },
      });
      const created = await prisma.$transaction(
        async (tx) => {
          const rows = await notifier.announce(
            tx,
            users.map((user) => user.id),
            { title, message },
          );
          await tx.auditLog.create({
            data: {
              actorId: adminId,
              action: 'NOTIFICATION_SENT',
              entity: 'Notification',
              entityId: audience,
              after: { audience, title, message, recipients: rows.length },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          return rows;
        },
        { timeout: 30_000 },
      );
      void notifier.dispatch(created);
      return { recipients: created.length };
    },

    async unreadCount(userId: string): Promise<UnreadCount> {
      return { count: await unread(userId) };
    },

    /** Marking an already read notification keeps its first readAt. Others' ids are 404. */
    async markRead(userId: string, id: string): Promise<Notification> {
      await prisma.notification.updateMany({
        where: { id, userId, readAt: null },
        data: { readAt: new Date() },
      });
      const row = await prisma.notification.findFirst({ where: { id, userId } });
      if (!row) throw notFound();
      return toNotification(row);
    },

    async markAllRead(userId: string): Promise<MarkAllReadResult> {
      const { count } = await prisma.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
      });
      return { updated: count };
    },

    /**
     * Save the device's Expo token for the caller. A token already saved for another user (same
     * phone, new login) moves to the caller. Keeps the newest PUSH_TOKENS_MAX_PER_USER devices.
     */
    async registerPushToken(userId: string, body: RegisterPushTokenBody): Promise<void> {
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await tx.pushToken.upsert({
          where: { token: body.token },
          create: { userId, token: body.token, platform: body.platform, lastSeenAt: now },
          update: { userId, platform: body.platform, lastSeenAt: now },
        });
        const extra = await tx.pushToken.findMany({
          where: { userId },
          orderBy: [{ lastSeenAt: 'desc' }, { id: 'desc' }],
          skip: PUSH_TOKENS_MAX_PER_USER,
          select: { id: true },
        });
        if (extra.length > 0) {
          await tx.pushToken.deleteMany({ where: { id: { in: extra.map((row) => row.id) } } });
        }
      });
    },

    /** On logout. Only the caller's own token; an unknown token is not an error. */
    async removePushToken(userId: string, token: string): Promise<void> {
      await prisma.pushToken.deleteMany({ where: { userId, token } });
    },
  };
}

export type NotificationsService = ReturnType<typeof createNotificationsService>;
