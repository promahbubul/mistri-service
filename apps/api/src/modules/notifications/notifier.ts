import { randomUUID } from 'node:crypto';

import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  STAFF_ROLES,
  NOTIFICATION_RECIPIENTS,
  buildNotification,
  pushData,
  type NotificationData,
  type NotificationParams,
  type NotificationRecipient,
  type NotificationType,
} from '../../contracts/index.ts';
import type { Logger } from 'pino';

import type { PushSender } from '../../lib/push.ts';

/** User ids behind the recipient roles of NOTIFICATION_RECIPIENTS; ADMINS is looked up. */
export interface NotificationTargets {
  customerId?: string | null;
  /** The worker's USER id (notifications belong to users, not to worker rows). */
  workerUserId?: string | null;
  raiserId?: string | null;
  buyerId?: string | null;
}

export interface NotifyInput {
  type: NotificationType;
  params?: NotificationParams;
  /** Ids the app opens on tap. Never personal data. */
  data?: NotificationData;
  to: NotificationTargets;
  /** The user who caused the event: never notified about their own action. */
  actorId?: string | null;
}

export interface CreatedNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data: NotificationData | null;
}

export interface NotifierDeps {
  prisma: PrismaClient;
  push: PushSender;
  logger: Logger;
}

const ANNOUNCE_CHUNK = 500;

function compactData(data: NotificationData | undefined): Record<string, string> | null {
  if (!data) return null;
  const entries = Object.entries(data).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  );
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/**
 * Notifications for every event (Phase G, decision E4): `record()` writes one row per recipient
 * inside the event's transaction, so the row exists only if the change committed. After the
 * commit, `dispatch()` sends Expo push; it never throws, so callers do not await it.
 */
export function createNotifier({ prisma, push, logger }: NotifierDeps) {
  async function recipients(
    tx: Prisma.TransactionClient,
    roles: readonly NotificationRecipient[],
    to: NotificationTargets,
  ): Promise<string[]> {
    const ids: (string | null | undefined)[] = [];
    for (const role of roles) {
      if (role === 'CUSTOMER') ids.push(to.customerId);
      else if (role === 'WORKER') ids.push(to.workerUserId);
      else if (role === 'RAISER') ids.push(to.raiserId);
      else if (role === 'BUYER') ids.push(to.buyerId);
      // AUDIENCE goes through announce().
      else if (role === 'AUDIENCE') continue;
      else {
        const admins = await tx.user.findMany({
          where: { role: { in: [...STAFF_ROLES] }, status: 'ACTIVE' },
          select: { id: true },
        });
        ids.push(...admins.map((admin) => admin.id));
      }
    }
    return [...new Set(ids.filter((id): id is string => typeof id === 'string'))];
  }

  async function record(
    tx: Prisma.TransactionClient,
    input: NotifyInput,
  ): Promise<CreatedNotification[]> {
    const userIds = (await recipients(tx, NOTIFICATION_RECIPIENTS[input.type], input.to)).filter(
      (id) => id !== input.actorId,
    );
    const { title, body } = buildNotification(input.type, input.params);
    const data = compactData(input.data);
    const created: CreatedNotification[] = [];
    // One insert per recipient (at most a handful): createMany would not return the ids push needs.
    for (const userId of userIds) {
      const row = await tx.notification.create({
        data: { userId, type: input.type, title, body, ...(data ? { data } : {}) },
        select: { id: true },
      });
      created.push({ id: row.id, userId, type: input.type, title, body, data });
    }
    return created;
  }

  /** The same text to many users: one insert for `ANNOUNCE_CHUNK` rows, not one for each. */
  async function announce(
    tx: Prisma.TransactionClient,
    userIds: readonly string[],
    text: { title: string; message: string },
  ): Promise<CreatedNotification[]> {
    const { title, body } = buildNotification('ANNOUNCEMENT', text);
    const created = userIds.map((userId) => ({
      id: randomUUID(),
      userId,
      type: 'ANNOUNCEMENT' as const,
      title,
      body,
      data: null,
    }));
    for (let i = 0; i < created.length; i += ANNOUNCE_CHUNK) {
      await tx.notification.createMany({
        data: created
          .slice(i, i + ANNOUNCE_CHUNK)
          .map(({ id, userId, type }) => ({ id, userId, type, title, body })),
      });
    }
    return created;
  }

  async function dispatch(created: readonly CreatedNotification[]): Promise<void> {
    if (!push.enabled || created.length === 0) return;
    try {
      const tokens = await prisma.pushToken.findMany({
        where: { userId: { in: [...new Set(created.map((n) => n.userId))] } },
        select: { userId: true, token: true },
      });
      const tokensOf = new Map<string, string[]>();
      for (const { userId, token } of tokens) {
        tokensOf.set(userId, [...(tokensOf.get(userId) ?? []), token]);
      }
      const messages = created.flatMap((notification) =>
        (tokensOf.get(notification.userId) ?? []).map((to) => ({
          to,
          title: notification.title,
          body: notification.body,
          data: pushData(notification),
        })),
      );
      const { deadTokens } = await push.send(messages);
      if (deadTokens.length > 0) {
        await prisma.pushToken.deleteMany({ where: { token: { in: deadTokens } } });
      }
    } catch (err) {
      logger.warn({ err }, 'Push dispatch failed');
    }
  }

  return { record, announce, dispatch };
}

export type Notifier = ReturnType<typeof createNotifier>;
