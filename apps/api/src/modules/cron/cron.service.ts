import type { PrismaClient } from '../../db/index.ts';
import {
  CRON_BATCH_SIZE,
  cleanupCutoffs,
  isCommissionOverdue,
  reminderDayStart,
  type CronJob,
  type CronResult,
} from '../../contracts/index.ts';

import { loadCommissionSettings } from '../../lib/commission-settings.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';

export interface CronServiceDeps {
  prisma: PrismaClient;
  notifier: Notifier;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

/**
 * Jobs hPanel cron calls (decisions C1–C6). Each is safe to run twice and touches at most
 * CRON_BATCH_SIZE rows per kind; `hasMore` says the next run goes on.
 */
export function createCronService({ prisma, notifier, now = () => new Date() }: CronServiceDeps) {
  /** Ids of the first CRON_BATCH_SIZE rows, and whether more are left. */
  function batch<T extends { id: string }>(rows: T[]): { ids: string[]; hasMore: boolean } {
    return {
      ids: rows.slice(0, CRON_BATCH_SIZE).map((row) => row.id),
      hasMore: rows.length > CRON_BATCH_SIZE,
    };
  }

  async function commissionReminder(at: Date) {
    const [settings, dues] = await Promise.all([
      loadCommissionSettings(prisma),
      prisma.commission.groupBy({
        by: ['workerId'],
        where: { status: 'DUE' },
        _sum: { amount: true },
        _min: { createdAt: true },
      }),
    ]);
    const overdue = dues
      .map((due) => ({
        workerId: due.workerId,
        dueTotal: due._sum.amount ?? 0,
        oldestDueAt: due._min.createdAt,
      }))
      .filter((due) => isCommissionOverdue(due, settings, at));
    if (overdue.length === 0) return { workersReminded: 0, adminsNotified: 0, hasMore: false };

    const dayStart = reminderDayStart(at);
    const workers = await prisma.worker.findMany({
      where: { id: { in: overdue.map((due) => due.workerId) } },
      select: { id: true, userId: true },
    });
    const userIdOf = new Map(workers.map((worker) => [worker.id, worker.userId]));
    const remindedToday = await prisma.notification.findMany({
      where: {
        type: 'COMMISSION_OVERDUE',
        userId: { in: workers.map((worker) => worker.userId) },
        createdAt: { gte: dayStart },
      },
      select: { userId: true },
    });
    const skip = new Set(remindedToday.map((row) => row.userId));
    const pending = overdue.filter((due) => {
      const userId = userIdOf.get(due.workerId);
      return userId !== undefined && !skip.has(userId);
    });
    const reminders = pending.slice(0, CRON_BATCH_SIZE);

    const created: CreatedNotification[] = [];
    // No transaction: each reminder stands alone, and a rerun skips who already got one today.
    for (const due of reminders) {
      created.push(
        ...(await notifier.record(prisma, {
          type: 'COMMISSION_OVERDUE',
          params: { amount: due.dueTotal },
          data: { workerId: due.workerId },
          to: { workerUserId: userIdOf.get(due.workerId) ?? null },
        })),
      );
    }

    let adminsNotified = 0;
    if (reminders.length > 0) {
      const summaryToday = await prisma.notification.count({
        where: { type: 'COMMISSION_OVERDUE_SUMMARY', createdAt: { gte: dayStart } },
      });
      if (summaryToday === 0) {
        const summary = await notifier.record(prisma, {
          type: 'COMMISSION_OVERDUE_SUMMARY',
          params: {
            count: overdue.length,
            amount: overdue.reduce((sum, due) => sum + due.dueTotal, 0),
          },
          to: {},
        });
        adminsNotified = summary.length;
        created.push(...summary);
      }
    }
    void notifier.dispatch(created);
    return {
      workersReminded: reminders.length,
      adminsNotified,
      hasMore: pending.length > CRON_BATCH_SIZE,
    };
  }

  async function cleanup(at: Date) {
    const cutoffs = cleanupCutoffs(at);
    const take = CRON_BATCH_SIZE + 1;
    const [notifications, refreshTokens, pushTokens, smsLogs] = await Promise.all([
      prisma.notification
        .findMany({
          where: { createdAt: { lt: cutoffs.notificationsBefore } },
          select: { id: true },
          take,
        })
        .then(batch),
      prisma.refreshToken
        .findMany({
          where: {
            OR: [
              { revokedAt: null, expiresAt: { lt: cutoffs.refreshTokensBefore } },
              { revokedAt: { lt: cutoffs.refreshTokensBefore } },
            ],
          },
          select: { id: true },
          take,
        })
        .then(batch),
      prisma.pushToken
        .findMany({
          where: { lastSeenAt: { lt: cutoffs.pushTokensBefore } },
          select: { id: true },
          take,
        })
        .then(batch),
      prisma.smsLog
        .findMany({
          where: { createdAt: { lt: cutoffs.smsLogsBefore } },
          select: { id: true },
          take,
        })
        .then(batch),
    ]);
    const [deletedNotifications, deletedRefreshTokens, deletedPushTokens, deletedSmsLogs] =
      await Promise.all([
        prisma.notification.deleteMany({ where: { id: { in: notifications.ids } } }),
        prisma.refreshToken.deleteMany({ where: { id: { in: refreshTokens.ids } } }),
        prisma.pushToken.deleteMany({ where: { id: { in: pushTokens.ids } } }),
        prisma.smsLog.deleteMany({ where: { id: { in: smsLogs.ids } } }),
      ]);
    return {
      notificationsDeleted: deletedNotifications.count,
      refreshTokensDeleted: deletedRefreshTokens.count,
      pushTokensDeleted: deletedPushTokens.count,
      smsLogsDeleted: deletedSmsLogs.count,
      hasMore:
        notifications.hasMore || refreshTokens.hasMore || pushTokens.hasMore || smsLogs.hasMore,
    };
  }

  return {
    /** POST /internal/cron/:job */
    async run(job: CronJob): Promise<CronResult> {
      const startedAt = now();
      const result =
        job === 'commission-reminder'
          ? { job, ...(await commissionReminder(startedAt)) }
          : { job, ...(await cleanup(startedAt)) };
      return {
        ...result,
        startedAt: startedAt.toISOString(),
        finishedAt: now().toISOString(),
      };
    },
  };
}

export type CronService = ReturnType<typeof createCronService>;
