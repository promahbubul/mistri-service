import type { PrismaClient } from '@mistri/db';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import type { Env } from './config/env.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { notFound } from './middlewares/not-found.ts';
import { requestId } from './middlewares/request-id.ts';
import { createAuthController } from './modules/auth/auth.controller.ts';
import { authRoutes } from './modules/auth/auth.routes.ts';
import { createAuthService } from './modules/auth/auth.service.ts';
import { healthRoutes } from './modules/health/health.routes.ts';

export type AppEnv = Pick<Env, 'NODE_ENV' | 'CORS_ORIGINS' | 'JWT_ACCESS_SECRET' | 'BCRYPT_COST'>;

export interface AppDeps {
  env: AppEnv;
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
  app.use(cookieParser());

  app.use(healthRoutes(prisma));

  const authService = createAuthService({ prisma, env });
  app.use('/api/v1/auth', authRoutes(createAuthController(authService, env)));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
