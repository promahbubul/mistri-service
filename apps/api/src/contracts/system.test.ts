import { describe, expect, it } from 'vitest';

import {
  CRON_BATCH_SIZE,
  CRON_JOBS,
  CRON_SCHEDULES,
  CRON_SECRET_HEADER,
  NOTIFICATION_RECIPIENTS,
  NOTIFICATION_RETENTION_DAYS,
  PUSH_TOKEN_STALE_DAYS,
  SMS_LOG_RETENTION_DAYS,
  REFRESH_TOKEN_RETENTION_DAYS,
  buildNotification,
  cleanupCutoffs,
  cronJobParamsSchema,
  cronJobPath,
  cronResultSchema,
  cronSecretSchema,
  healthSchema,
  reminderDayStart,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-12T04:00:00.000Z');

describe('cron jobs', () => {
  it('has a schedule for every job, in UTC, matching the Dhaka time', () => {
    for (const job of CRON_JOBS) {
      const { cronUtc, dhakaTime } = CRON_SCHEDULES[job];
      const [minute, hour] = cronUtc.split(' ').map(Number) as [number, number];
      const dhakaMinutes = (hour * 60 + minute + 6 * 60) % (24 * 60);
      const [h, m] = dhakaTime.split(':').map(Number) as [number, number];
      expect(dhakaMinutes).toBe(h * 60 + m);
    }
    expect(CRON_SCHEDULES['commission-reminder'].dhakaTime).toBe('10:00');
    expect(CRON_SCHEDULES.cleanup.dhakaTime).toBe('03:00');
  });

  it('builds paths and refuses unknown jobs', () => {
    expect(cronJobPath('cleanup')).toBe('/internal/cron/cleanup');
    expect(cronJobParamsSchema.safeParse({ job: 'cleanup' }).success).toBe(true);
    expect(cronJobParamsSchema.safeParse({ job: 'drop-tables' }).success).toBe(false);
  });

  it('needs a long secret, sent in a lower-case header', () => {
    expect(CRON_SECRET_HEADER).toBe('x-cron-secret');
    expect(cronSecretSchema.safeParse('short').success).toBe(false);
    expect(cronSecretSchema.safeParse('x'.repeat(32)).success).toBe(true);
  });

  it('keeps batches small enough for 120 seconds', () => {
    expect(CRON_BATCH_SIZE).toBeLessThanOrEqual(1000);
  });
});

describe('cutoffs', () => {
  it('uses the retention periods', () => {
    const cutoffs = cleanupCutoffs(NOW);
    expect(NOW.getTime() - cutoffs.notificationsBefore.getTime()).toBe(
      NOTIFICATION_RETENTION_DAYS * DAY_MS,
    );
    expect(NOW.getTime() - cutoffs.refreshTokensBefore.getTime()).toBe(
      REFRESH_TOKEN_RETENTION_DAYS * DAY_MS,
    );
    expect(NOW.getTime() - cutoffs.pushTokensBefore.getTime()).toBe(PUSH_TOKEN_STALE_DAYS * DAY_MS);
    expect(NOW.getTime() - cutoffs.smsLogsBefore.getTime()).toBe(SMS_LOG_RETENTION_DAYS * DAY_MS);
  });

  it('starts the reminder day at Dhaka midnight', () => {
    expect(reminderDayStart(NOW).toISOString()).toBe('2026-12-11T18:00:00.000Z');
    // 19:00 UTC is already the next day in Dhaka.
    expect(reminderDayStart(new Date('2026-12-12T19:00:00Z')).toISOString()).toBe(
      '2026-12-12T18:00:00.000Z',
    );
  });
});

describe('commission overdue summary', () => {
  it('goes to the admins with the count and total', () => {
    expect(NOTIFICATION_RECIPIENTS.COMMISSION_OVERDUE_SUMMARY).toEqual(['ADMINS']);
    expect(
      buildNotification('COMMISSION_OVERDUE_SUMMARY', { count: 7, amount: 3_550_000 }),
    ).toEqual({
      title: 'বকেয়া কমিশনের তালিকা',
      body: '৭ জন মিস্ত্রীর বকেয়া সীমা পার হয়েছে, মোট ৳৩৫,৫০০। কমিশন পেজে দেখুন।',
    });
    expect(buildNotification('COMMISSION_OVERDUE_SUMMARY').body).toBe(
      'কয়েকজন মিস্ত্রীর বকেয়া সীমা পার হয়েছে। কমিশন পেজে দেখুন।',
    );
  });
});

describe('responses', () => {
  const run = {
    hasMore: false,
    startedAt: '2026-12-12T04:00:00.000Z',
    finishedAt: '2026-12-12T04:00:02.000Z',
  };

  it('parse each job result and refuse fields of the other job', () => {
    expect(
      cronResultSchema.safeParse({
        job: 'commission-reminder',
        workersReminded: 3,
        adminsNotified: 2,
        ...run,
      }).success,
    ).toBe(true);
    expect(
      cronResultSchema.safeParse({
        job: 'cleanup',
        notificationsDeleted: 1000,
        refreshTokensDeleted: 4,
        pushTokensDeleted: 0,
        ...run,
        hasMore: true,
      }).success,
    ).toBe(true);
    expect(
      cronResultSchema.safeParse({ job: 'cleanup', workersReminded: 3, adminsNotified: 2, ...run })
        .success,
    ).toBe(false);
  });

  it('health is only ok', () => {
    expect(healthSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' });
    expect(healthSchema.safeParse({ status: 'down' }).success).toBe(false);
  });

  it('register as OpenAPI components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/health',
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: healthSchema } } },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toContain('Health');
  });
});
