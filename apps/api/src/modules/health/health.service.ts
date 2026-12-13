import type { PrismaClient } from '../../db/index.ts';

import { AppError } from '../../shared/app-error.ts';

export type HealthDb = Pick<PrismaClient, '$queryRaw'>;

/** Throws 503 when the database does not answer `SELECT 1`. */
export async function checkDatabase(db: HealthDb): Promise<void> {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch (cause) {
    throw new AppError(503, 'INTERNAL_ERROR', 'ডাটাবেস এখন সাড়া দিচ্ছে না', undefined, { cause });
  }
}
