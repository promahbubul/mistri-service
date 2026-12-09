import { PrismaMariaDb } from '@prisma/adapter-mariadb';

import { PrismaClient } from './generated/prisma/client.ts';

export * from './generated/prisma/client.ts';

export interface CreatePrismaClientOptions {
  /** mysql://user:pass@host:port/db  (TLS is always enabled; TiDB Cloud requires it) */
  databaseUrl: string;
  /** Max pooled connections. Keep small: TiDB Serverless limits connections. */
  connectionLimit?: number;
}

/** Build a PrismaClient over the MariaDB driver adapter (works with MySQL and TiDB). */
export function createPrismaClient({
  databaseUrl,
  connectionLimit = 5,
}: CreatePrismaClientOptions): PrismaClient {
  const url = new URL(databaseUrl);
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    connectionLimit,
    connectTimeout: 10_000,
    ssl: { rejectUnauthorized: true, minVersion: 'TLSv1.2' },
  });
  return new PrismaClient({ adapter });
}
