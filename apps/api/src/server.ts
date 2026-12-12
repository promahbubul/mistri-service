import { createPrismaClient } from '@mistri/db';

import { createApp } from './app.ts';
import { loadEnv } from './config/env.ts';
import { createLogger } from './lib/logger.ts';
import { createMailer, createSmtpTransport, smtpConfigFromEnv } from './lib/mailer.ts';
import { createNidCrypto, nidKeysFromEnv } from './lib/nid-crypto.ts';
import { createExpoTransport, createPushSender } from './lib/push.ts';
import { createStorage, storageConfigFromEnv } from './lib/storage.ts';

/** How long in-flight requests get to finish after SIGTERM before the process is killed. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

const env = loadEnv();
const logger = createLogger(env);
// One Prisma client (and connection pool) per process.
const prisma = createPrismaClient({
  databaseUrl: env.DATABASE_URL,
  connectionLimit: env.DB_CONNECTION_LIMIT,
});
const storageConfig = storageConfigFromEnv(env);
if (!storageConfig) logger.warn('Cloudinary keys are not set: uploads answer 503');
const nidKeys = nidKeysFromEnv(env);
if (!nidKeys) logger.warn('NID keys are not set: worker applications answer 503');
const smtpConfig = smtpConfigFromEnv(env);
if (!smtpConfig) logger.warn('SMTP is not set: OTP emails are only logged');
const app = createApp({
  env,
  logger,
  prisma,
  storage: createStorage(storageConfig),
  nid: createNidCrypto(nidKeys),
  push: createPushSender({ transport: createExpoTransport(env.EXPO_ACCESS_TOKEN), logger }),
  mailer: createMailer({
    transport: smtpConfig && createSmtpTransport(smtpConfig),
    from: smtpConfig?.from ?? '',
    logger,
  }),
});

const server = app.listen(env.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'Could not start the server');
    process.exit(1);
  }
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Mistri API listening');
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down');

  const forceExit = setTimeout(() => {
    logger.error('Shutdown timed out, exiting');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  server.close((closeError) => {
    prisma
      .$disconnect()
      .catch((err: unknown) => logger.error({ err }, 'Prisma disconnect failed'))
      .finally(() => process.exit(closeError ? 1 : 0));
  });
  server.closeIdleConnections();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});
