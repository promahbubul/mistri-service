import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { createPrismaClient, type PrismaClient } from '../db/index.ts';
import { pino } from 'pino';

import type { AppEnv } from '../app.ts';

export const testLogger = pino({ level: 'silent' });

export const testEnv: AppEnv = {
  NODE_ENV: 'test',
  CORS_ORIGINS: ['https://mistri.example'],
  JWT_ACCESS_SECRET: 'test-only-secret-that-is-long-enough-123456',
  BCRYPT_COST: 10,
  DEFAULT_OTP: '123456',
};

/** TEST_DATABASE_URL from the environment (CI) or apps/api/.env (local). Nothing else is read from .env. */
function readTestDatabaseUrl(): string | undefined {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const file = new URL('../../.env', import.meta.url);
  if (!existsSync(file)) return undefined;
  return parseEnv(readFileSync(file, 'utf8')).TEST_DATABASE_URL;
}

export const testDatabaseUrl = readTestDatabaseUrl();

/**
 * Prisma client for the integration tests. Refuses any database whose name does not contain
 * "test", because the tests delete rows.
 */
export function createTestPrisma(): PrismaClient {
  if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL is not set');
  const database = new URL(testDatabaseUrl).pathname.slice(1);
  if (!database.includes('test')) {
    throw new Error(`Refusing to run tests against "${database}": the name must contain "test"`);
  }
  return createPrismaClient({ databaseUrl: testDatabaseUrl, connectionLimit: 3 });
}

/** Delete everything the auth tests create, children first. */
export async function resetAuthTables(prisma: PrismaClient): Promise<void> {
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.otpCode.deleteMany();
  await prisma.smsLog.deleteMany();
  await prisma.accessBlock.deleteMany();
  await prisma.appSetting.deleteMany({ where: { key: { in: ['sms', 'access'] } } });
  // Commissions, settlements, reviews and bookings point at workers and users (ON DELETE RESTRICT).
  // Complaints point at bookings and users (ON DELETE RESTRICT).
  await prisma.complaint.deleteMany();
  await prisma.commission.deleteMany();
  await prisma.commissionSettlement.deleteMany();
  await prisma.review.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.booking.deleteMany();
  // Orders point at their buyer (ON DELETE RESTRICT); items and status logs cascade.
  await prisma.order.deleteMany();
  // Workers point at users (ON DELETE RESTRICT); their skills, areas and portfolio cascade.
  await prisma.worker.deleteMany();
  await prisma.user.deleteMany();
}

/** Our own store (made by the migration): where test products live unless a test needs another. */
export async function ownStoreId(prisma: PrismaClient): Promise<number> {
  const store = await prisma.store.findFirstOrThrow({
    where: { isOwn: true },
    select: { id: true },
  });
  return store.id;
}
