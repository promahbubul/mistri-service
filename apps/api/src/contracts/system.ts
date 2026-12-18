/**
 * System contract (M16): scheduled jobs and health checks. Decisions C1–C6, docs/decisions/0003.
 *
 * Hostinger shared hosting runs no timers, so hPanel's cron calls the api over HTTPS:
 *   curl -fsS -X POST -H "X-Cron-Secret: $CRON_SECRET" https://api.<domain>/api/v1/internal/cron/<job>
 *
 * NOT checked here (apps/api must do it in the service):
 * - POST /api/v1/internal/cron/:job: compare the header with env `CRON_SECRET` using
 *   `crypto.timingSafeEqual` (equal lengths first), else 401 UNAUTHENTICATED; an unknown job is
 *   404 NOT_FOUND. No user token, no rate limit, never in the public OpenAPI document. The
 *   logger already redacts `x-cron-secret`.
 * - every job is safe to run twice (idempotent) and finishes well inside Hostinger's 120 s:
 *   at most CRON_BATCH_SIZE rows per kind per call; `hasMore` tells the next run to go on.
 * - commission-reminder: every worker for whom `isCommissionOverdue()` holds (settings from
 *   app_settings) and who has no COMMISSION_OVERDUE notification since `reminderDayStart(now)`
 *   gets one (amount = their due total). Then, if any worker was reminded, every active admin
 *   gets one COMMISSION_OVERDUE_SUMMARY (count, amount = sum), also once per Dhaka day.
 * - cleanup: delete with the cutoffs from `cleanupCutoffs(now)`:
 *   notifications createdAt < notificationsBefore; refresh_tokens whose expiresAt, or revokedAt
 *   when set, is < refreshTokensBefore; push_tokens lastSeenAt < pushTokensBefore;
 *   sms_logs createdAt < smsLogsBefore.
 * - GET /health (no database) and GET /ready (`SELECT 1`, else 503) are mounted at the root, not
 *   under /api/v1, for Hostinger and the uptime monitor.
 */
import { z } from 'zod';

import { notificationRetentionCutoff } from './notifications.ts';
import { dhakaDateOf, dhakaDayRangeToUtc } from './worker-dashboard.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const countSchema = z.number().int().nonnegative();

// ── Jobs (C1) ───────────────────────────────────────────────────────────

export const CRON_JOBS = ['commission-reminder', 'cleanup'] as const;
export type CronJob = (typeof CRON_JOBS)[number];
export const cronJobSchema = z.enum(CRON_JOBS).meta({ id: 'CronJob' });

export interface CronSchedule {
  /** hPanel cron expression. hPanel runs in UTC. */
  cronUtc: string;
  /** The same time in Asia/Dhaka, for people. */
  dhakaTime: string;
  description: string;
}

/** What to enter in hPanel → Advanced → Cron Jobs. */
export const CRON_SCHEDULES: Record<CronJob, CronSchedule> = {
  'commission-reminder': {
    cronUtc: '0 4 * * *',
    dhakaTime: '10:00',
    description: 'Remind workers whose commission is overdue; one summary to the admins.',
  },
  cleanup: {
    cronUtc: '0 21 * * *',
    dhakaTime: '03:00',
    description:
      'Delete old notifications, dead refresh tokens, unused push tokens and old SMS logs.',
  },
};

/** Path of a job under /api/v1. */
export function cronJobPath(job: CronJob): string {
  return `/internal/cron/${job}`;
}

export const cronJobParamsSchema = z.object({ job: cronJobSchema });
export type CronJobParams = z.infer<typeof cronJobParamsSchema>;

// ── Auth (C5) ───────────────────────────────────────────────────────────

/** Header name as Express sees it (lower case). */
export const CRON_SECRET_HEADER = 'x-cron-secret';
export const CRON_SECRET_MIN_LENGTH = 32;

/** For the api's env check: `CRON_SECRET` must be long enough to resist guessing. */
export const cronSecretSchema = z
  .string()
  .min(CRON_SECRET_MIN_LENGTH, `CRON_SECRET needs at least ${CRON_SECRET_MIN_LENGTH} characters`);

// ── Limits and cutoffs (C2–C4) ──────────────────────────────────────────

/** Most rows one call deletes or notifies per kind, so a call stays far below 120 s. */
export const CRON_BATCH_SIZE = 1000;
/** Expired or revoked refresh tokens are kept this long (reuse detection, support questions). */
export const REFRESH_TOKEN_RETENTION_DAYS = 30;
/** A push token not seen for this long belongs to a lost or wiped phone. */
export const PUSH_TOKEN_STALE_DAYS = 90;
/** The admin SMS page shows this much history. */
export const SMS_LOG_RETENTION_DAYS = 90;

export interface CleanupCutoffs {
  notificationsBefore: Date;
  refreshTokensBefore: Date;
  pushTokensBefore: Date;
  smsLogsBefore: Date;
}

export function cleanupCutoffs(now: Date): CleanupCutoffs {
  return {
    notificationsBefore: notificationRetentionCutoff(now),
    refreshTokensBefore: new Date(now.getTime() - REFRESH_TOKEN_RETENTION_DAYS * DAY_MS),
    pushTokensBefore: new Date(now.getTime() - PUSH_TOKEN_STALE_DAYS * DAY_MS),
    smsLogsBefore: new Date(now.getTime() - SMS_LOG_RETENTION_DAYS * DAY_MS),
  };
}

/** Start of today in Asia/Dhaka (UTC instant): reminders go out at most once per Dhaka day. */
export function reminderDayStart(now: Date): Date {
  const today = dhakaDateOf(now);
  return dhakaDayRangeToUtc(today, today).start;
}

// ── Results ─────────────────────────────────────────────────────────────

const cronRunFields = {
  hasMore: z.boolean().meta({ description: 'A batch was full; the next run continues.' }),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime(),
};

export const cronResultSchema = z
  .discriminatedUnion('job', [
    z.object({
      job: z.literal('commission-reminder'),
      workersReminded: countSchema,
      adminsNotified: countSchema,
      ...cronRunFields,
    }),
    z.object({
      job: z.literal('cleanup'),
      notificationsDeleted: countSchema,
      refreshTokensDeleted: countSchema,
      pushTokensDeleted: countSchema,
      /** Older runs of the api did not send it. */
      smsLogsDeleted: countSchema.optional(),
      ...cronRunFields,
    }),
  ])
  .meta({ id: 'CronResult' });
export type CronResult = z.infer<typeof cronResultSchema>;

// ── Health (C6) ─────────────────────────────────────────────────────────

/** `{ data: … }` of GET /health and GET /ready. */
export const healthSchema = z.object({ status: z.literal('ok') }).meta({ id: 'Health' });
export type Health = z.infer<typeof healthSchema>;
