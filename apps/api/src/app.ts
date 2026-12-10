import type { PrismaClient } from '@mistri/db';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import type { Env } from './config/env.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { notFound } from './middlewares/not-found.ts';
import { requestId } from './middlewares/request-id.ts';
import { healthRoutes } from './modules/health/health.routes.ts';

export interface AppDeps {
  env: Pick<Env, 'CORS_ORIGINS'>;
  logger: Logger;
  prisma: PrismaClient;
}

/** Build the Express app. No listen() here, so tests can use it with Supertest. */
export function createApp({ env, logger, prisma }: AppDeps): Express {
  const app = express();

  // Hostinger runs the app behind one proxy: trust it so req.ip is the client's address.
  app.set('trust proxy', 1);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use(healthRoutes(prisma));
  // Feature routers are mounted under /api/v1 here (auth, workers, bookings…).

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
