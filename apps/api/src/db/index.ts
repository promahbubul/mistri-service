import { PrismaMariaDb } from '@prisma/adapter-mariadb';

import { PrismaClient } from './generated/prisma/client.ts';

export * from './generated/prisma/client.ts';

export interface CreatePrismaClientOptions {
  /**
   * mysql://user:pass@host:port/db
   * - `?sslaccept=strict`: TLS with certificate check (TiDB Cloud, any remote host)
   * - no `sslaccept`: plain connection, allowed only to localhost (Hostinger MySQL, CI MariaDB)
   */
  databaseUrl: string;
  /** Max pooled connections. Keep small: TiDB Serverless and shared hosting limit connections. */
  connectionLimit?: number;
}

/** Run on every new connection: strings in queries use the same collation as the tables. */
export const SESSION_INIT_SQL = 'SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export interface ConnectionOptions {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl: { rejectUnauthorized: true; minVersion: 'TLSv1.2' } | undefined;
}

/**
 * Parse a DATABASE_URL into driver options. Refuses a plain (non-TLS) connection to a remote
 * host, so a missing `?sslaccept=strict` can never send passwords over the network in clear text.
 */
export function connectionOptionsFromUrl(databaseUrl: string): ConnectionOptions {
  const url = new URL(databaseUrl);
  if (url.protocol !== 'mysql:') {
    throw new Error('DATABASE_URL must start with mysql://');
  }
  const sslaccept = url.searchParams.get('sslaccept');
  if (sslaccept !== null && sslaccept !== 'strict') {
    throw new Error('DATABASE_URL: only ?sslaccept=strict is supported (certificates are checked)');
  }
  const tls = sslaccept === 'strict';
  if (!tls && !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `DATABASE_URL: add ?sslaccept=strict for the remote host ${url.hostname} (TLS is required)`,
    );
  }
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    ssl: tls ? { rejectUnauthorized: true, minVersion: 'TLSv1.2' } : undefined,
  };
}

/** Build a PrismaClient over the MariaDB driver adapter (works with MySQL, MariaDB and TiDB). */
export function createPrismaClient({
  databaseUrl,
  connectionLimit = 5,
}: CreatePrismaClientOptions): PrismaClient {
  const adapter = new PrismaMariaDb({
    ...connectionOptionsFromUrl(databaseUrl),
    connectionLimit,
    connectTimeout: 10_000,
    // Hostinger caps new connections per database user per hour (500). The driver's default keeps
    // `connectionLimit` idle connections open and re-opens them whenever the server drops one, so
    // a quiet API used up that cap. Keep no idle connections, and close them ourselves before the
    // server's wait_timeout (20 s on Hostinger) does.
    minimumIdle: 0,
    idleTimeout: 15,
    // MariaDB 11.2+ gives prepared-statement strings utf8mb4_general_ci while the tables use
    // utf8mb4_unicode_ci, so Prisma's `contains` (LIKE CONCAT('%', ?, '%')) failed with
    // "Illegal mix of collations". Pin the session to the tables' collation.
    initSql: SESSION_INIT_SQL,
  });
  return new PrismaClient({ adapter });
}
