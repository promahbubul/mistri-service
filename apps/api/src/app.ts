import type { PrismaClient } from './db/index.ts';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import type { Env } from './config/env.ts';
import { redactUrl } from './lib/logger.ts';
import { createNidCrypto, type NidCrypto } from './lib/nid-crypto.ts';
import { createPushSender, type PushSender } from './lib/push.ts';
import type { SecretBox } from './lib/secret-box.ts';
import type { BulkSmsBdConfig, SmsSender } from './lib/sms.ts';
import { createStorage, type Storage } from './lib/storage.ts';
import { createAuthenticate } from './middlewares/authenticate.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { notFound } from './middlewares/not-found.ts';
import { requestId } from './middlewares/request-id.ts';
import { createAuthController } from './modules/auth/auth.controller.ts';
import { authRoutes } from './modules/auth/auth.routes.ts';
import { createAccessController } from './modules/access/access.controller.ts';
import { accessPublicRoutes, adminAccessRoutes } from './modules/access/access.routes.ts';
import { createAccessService } from './modules/access/access.service.ts';
import { createAuditController } from './modules/audit/audit.controller.ts';
import { adminAuditRoutes } from './modules/audit/audit.routes.ts';
import { createAuditService } from './modules/audit/audit.service.ts';
import { createAuthService } from './modules/auth/auth.service.ts';
import { createBookingActionsController } from './modules/bookings/booking-actions.controller.ts';
import { createBookingActionsService } from './modules/bookings/booking-actions.service.ts';
import { createBookingsController } from './modules/bookings/bookings.controller.ts';
import { adminBookingRoutes, bookingRoutes } from './modules/bookings/bookings.routes.ts';
import { createBookingsService } from './modules/bookings/bookings.service.ts';
import { createCatalogController } from './modules/catalog/catalog.controller.ts';
import { adminCatalogRoutes, catalogRoutes } from './modules/catalog/catalog.routes.ts';
import { createCatalogService } from './modules/catalog/catalog.service.ts';
import { createCommissionsController } from './modules/commissions/commissions.controller.ts';
import {
  adminCommissionRoutes,
  commissionRoutes,
} from './modules/commissions/commissions.routes.ts';
import { createCommissionsService } from './modules/commissions/commissions.service.ts';
import { createCronController } from './modules/cron/cron.controller.ts';
import { cronRoutes } from './modules/cron/cron.routes.ts';
import { createCronService } from './modules/cron/cron.service.ts';
import { createComplaintsController } from './modules/complaints/complaints.controller.ts';
import { adminComplaintRoutes, complaintRoutes } from './modules/complaints/complaints.routes.ts';
import { createComplaintsService } from './modules/complaints/complaints.service.ts';
import { createContactMessagesController } from './modules/contact-messages/contact-messages.controller.ts';
import {
  adminContactMessageRoutes,
  contactMessageRoutes,
} from './modules/contact-messages/contact-messages.routes.ts';
import { createContactMessagesService } from './modules/contact-messages/contact-messages.service.ts';
import { docsRoutes } from './modules/docs/docs.routes.ts';
import { healthRoutes } from './modules/health/health.routes.ts';
import { createNotificationsController } from './modules/notifications/notifications.controller.ts';
import { notificationRoutes } from './modules/notifications/notifications.routes.ts';
import { createNotificationsService } from './modules/notifications/notifications.service.ts';
import { createNotifier } from './modules/notifications/notifier.ts';
import { createOrdersController } from './modules/orders/orders.controller.ts';
import { createAdminOrdersController } from './modules/orders/admin-orders.controller.ts';
import { createAdminOrdersService } from './modules/orders/admin-orders.service.ts';
import { adminOrderRoutes, orderRoutes } from './modules/orders/orders.routes.ts';
import { createOrdersService } from './modules/orders/orders.service.ts';
import { createProductsController } from './modules/products/products.controller.ts';
import { adminProductRoutes, productRoutes } from './modules/products/products.routes.ts';
import { createProductsService } from './modules/products/products.service.ts';
import { createStoresController } from './modules/stores/stores.controller.ts';
import { adminStoreRoutes } from './modules/stores/stores.routes.ts';
import { createStoresService } from './modules/stores/stores.service.ts';
import { createSmsController } from './modules/sms/sms.controller.ts';
import { adminSmsRoutes } from './modules/sms/sms.routes.ts';
import { createSmsService } from './modules/sms/sms.service.ts';
import { createReportsController } from './modules/reports/reports.controller.ts';
import { adminReportRoutes } from './modules/reports/reports.routes.ts';
import { createReportsService } from './modules/reports/reports.service.ts';
import { createReviewsController } from './modules/reviews/reviews.controller.ts';
import { adminReviewRoutes, reviewRoutes } from './modules/reviews/reviews.routes.ts';
import { createReviewsService } from './modules/reviews/reviews.service.ts';
import { createSettlementsController } from './modules/settlements/settlements.controller.ts';
import {
  adminSettlementRoutes,
  settlementRoutes,
} from './modules/settlements/settlements.routes.ts';
import { createSettlementsService } from './modules/settlements/settlements.service.ts';
import { createStatsController } from './modules/stats/stats.controller.ts';
import { adminStatsRoutes } from './modules/stats/stats.routes.ts';
import { createStatsService } from './modules/stats/stats.service.ts';
import { createUploadsController } from './modules/uploads/uploads.controller.ts';
import { uploadsRoutes } from './modules/uploads/uploads.routes.ts';
import { createUploadsService } from './modules/uploads/uploads.service.ts';
import { createAdminWorkersController } from './modules/workers/admin-workers.controller.ts';
import { createAdminWorkersService } from './modules/workers/admin-workers.service.ts';
import { createWorkerDashboardService } from './modules/workers/worker-dashboard.service.ts';
import { createWorkerSearchService } from './modules/workers/worker-search.service.ts';
import { createWorkersController } from './modules/workers/workers.controller.ts';
import {
  adminWorkerRoutes,
  workerPublicRoutes,
  workerSelfRoutes,
} from './modules/workers/workers.routes.ts';
import { createWorkersService } from './modules/workers/workers.service.ts';
import { createUsersController } from './modules/users/users.controller.ts';
import { createStaffController } from './modules/users/staff.controller.ts';
import { adminStaffRoutes } from './modules/users/staff.routes.ts';
import { createStaffService } from './modules/users/staff.service.ts';
import { adminUserRoutes, meRoutes } from './modules/users/users.routes.ts';
import { createUsersService } from './modules/users/users.service.ts';

export type AppEnv = Pick<
  Env,
  'NODE_ENV' | 'CORS_ORIGINS' | 'JWT_ACCESS_SECRET' | 'BCRYPT_COST' | 'CRON_SECRET' | 'DEFAULT_OTP'
> &
  Partial<Pick<Env, 'OTP_WEB_DOMAIN' | 'TRUSTED_PROXY_IPS'>>;

export interface AppDeps {
  env: AppEnv;
  logger: Logger;
  prisma: PrismaClient;
  /** Cloudinary storage; without it every upload answers 503 (tests that do not upload). */
  storage?: Storage;
  /** NID encryption; without it worker applications answer 503. */
  nid?: NidCrypto;
  /** Expo push; without it notifications are only stored (tests, local runs). */
  push?: PushSender;
  /**
   * Tests: a fixed SMS sender (null = SMS off). Left out: the gateway the admin saved on the SMS
   * page, else `smsEnv`; with neither the default OTP works (decision 0007).
   */
  sms?: SmsSender | null;
  /** SMS_PROVIDER / SMS_API_KEY / SMS_SENDER_ID from the env. */
  smsEnv?: BulkSmsBdConfig | null;
  /** Seals secrets saved in app_settings (the SMS API key). */
  secrets?: SecretBox | null;
  /** Tests: the HTTP client the SMS gateway uses. */
  smsFetch?: typeof fetch;
}

/** Build the Express app. No listen() here, so tests can use it with Supertest. */
export function createApp({
  env,
  logger,
  prisma,
  storage = createStorage(null),
  nid = createNidCrypto(null),
  push = createPushSender({ transport: null, logger }),
  sms,
  smsEnv = null,
  secrets = null,
  smsFetch,
}: AppDeps): Express {
  const app = express();

  // Hostinger runs the app behind one proxy: trust it so req.ip is the client's address. The
  // website's server (TRUSTED_PROXY_IPS) forwards for its users, so it is trusted too.
  const trustedProxies = new Set(env.TRUSTED_PROXY_IPS ?? []);
  app.set(
    'trust proxy',
    (address: string, hop: number) =>
      hop === 0 || trustedProxies.has(address.replace(/^::ffff:/, '')),
  );

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      autoLogging: { ignore: (req) => req.url === '/health' },
      // The URL carries the query string: mask search terms that may be phone numbers.
      serializers: {
        req: (req: { url?: string }) => ({ ...req, url: req.url && redactUrl(req.url) }),
      },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(healthRoutes(prisma));
  app.use('/api/v1/docs', docsRoutes());

  const smsService = createSmsService({
    prisma,
    logger,
    envConfig: smsEnv,
    secrets,
    sender: sms,
    fetchImpl: smsFetch,
  });
  const accessService = createAccessService({ prisma });
  const accessController = createAccessController(accessService);
  app.use('/api/v1', accessPublicRoutes(accessController));
  const authService = createAuthService({
    prisma,
    env,
    storage,
    sms: smsService,
    access: accessService,
  });
  app.use('/api/v1/auth', authRoutes(createAuthController(authService, env)));

  const authenticate = createAuthenticate({ prisma, env });
  const notifier = createNotifier({ prisma, push, logger });
  const usersController = createUsersController(
    createUsersService({ prisma, env, auth: authService, storage, logger }),
    env,
  );
  app.use('/api/v1/me', meRoutes(usersController, authenticate));
  app.use('/api/v1/admin/users', adminUserRoutes(usersController, authenticate));
  app.use(
    '/api/v1/admin/staff',
    adminStaffRoutes(createStaffController(createStaffService({ prisma, env })), authenticate),
  );

  const catalogController = createCatalogController(
    createCatalogService({ prisma, storage, logger }),
  );
  app.use('/api/v1', catalogRoutes(catalogController));
  app.use('/api/v1/admin', adminCatalogRoutes(catalogController, authenticate));

  const uploadsController = createUploadsController(createUploadsService({ storage }));
  app.use('/api/v1/uploads', uploadsRoutes(uploadsController, authenticate));

  const workersService = createWorkersService({ prisma, storage, nid, logger, notifier });
  const workersController = createWorkersController(
    workersService,
    createWorkerSearchService({ prisma, storage }),
    createWorkerDashboardService({ prisma }),
  );
  app.use('/api/v1/workers', workerSelfRoutes(workersController, authenticate));
  app.use('/api/v1/workers', workerPublicRoutes(workersController));
  const adminWorkersController = createAdminWorkersController(
    createAdminWorkersService({
      prisma,
      storage,
      nid,
      notifier,
      env,
      applications: workersService,
    }),
    workersService,
  );
  app.use('/api/v1/admin/workers', adminWorkerRoutes(adminWorkersController, authenticate));

  const bookingsService = createBookingsService({ prisma, storage, notifier });
  const bookingsController = createBookingsController(bookingsService);
  const bookingActionsController = createBookingActionsController(
    createBookingActionsService({
      prisma,
      storage,
      bookings: bookingsService,
      notifier,
    }),
  );
  const reviewsController = createReviewsController(createReviewsService({ prisma, notifier }));
  app.use('/api/v1/bookings', reviewRoutes(reviewsController, authenticate));
  app.use('/api/v1/admin/reviews', adminReviewRoutes(reviewsController, authenticate));
  app.use(
    '/api/v1/bookings',
    bookingRoutes(bookingsController, bookingActionsController, authenticate),
  );
  app.use(
    '/api/v1/admin/bookings',
    adminBookingRoutes(bookingsController, bookingActionsController, authenticate),
  );

  const commissionsController = createCommissionsController(
    createCommissionsService({ prisma, notifier, storage }),
  );
  app.use('/api/v1/commissions', commissionRoutes(commissionsController, authenticate));
  app.use('/api/v1/admin', adminCommissionRoutes(commissionsController, authenticate));

  const settlementsController = createSettlementsController(
    createSettlementsService({ prisma, storage, notifier }),
  );
  app.use('/api/v1', settlementRoutes(settlementsController, authenticate));
  app.use('/api/v1/admin', adminSettlementRoutes(settlementsController, authenticate));

  const notificationsController = createNotificationsController(
    createNotificationsService({ prisma, notifier }),
  );
  app.use('/api/v1', notificationRoutes(notificationsController, authenticate));

  const complaintsController = createComplaintsController(
    createComplaintsService({ prisma, notifier }),
  );
  app.use('/api/v1/complaints', complaintRoutes(complaintsController, authenticate));
  app.use('/api/v1/admin/complaints', adminComplaintRoutes(complaintsController, authenticate));
  const contactMessagesController = createContactMessagesController(
    createContactMessagesService({ prisma }),
  );
  app.use('/api/v1/contact-messages', contactMessageRoutes(contactMessagesController));
  app.use(
    '/api/v1/admin/contact-messages',
    adminContactMessageRoutes(contactMessagesController, authenticate),
  );

  app.use(
    '/api/v1/admin/stats',
    adminStatsRoutes(createStatsController(createStatsService({ prisma, storage })), authenticate),
  );
  app.use('/api/v1/admin/sms', adminSmsRoutes(createSmsController(smsService), authenticate));
  app.use('/api/v1/admin', adminAccessRoutes(accessController, authenticate));
  app.use(
    '/api/v1/admin/audit-logs',
    adminAuditRoutes(createAuditController(createAuditService({ prisma })), authenticate),
  );

  app.use(
    '/api/v1/admin/reports',
    adminReportRoutes(createReportsController(createReportsService({ prisma })), authenticate),
  );

  const productsController = createProductsController(createProductsService({ prisma, storage }));
  app.use('/api/v1', productRoutes(productsController));
  app.use('/api/v1/admin', adminProductRoutes(productsController, authenticate));
  app.use(
    '/api/v1/admin',
    adminStoreRoutes(createStoresController(createStoresService({ prisma })), authenticate),
  );
  app.use(
    '/api/v1/orders',
    orderRoutes(
      createOrdersController(createOrdersService({ prisma, storage, notifier })),
      authenticate,
    ),
  );
  app.use(
    '/api/v1/admin/orders',
    adminOrderRoutes(
      createAdminOrdersController(createAdminOrdersService({ prisma, storage, notifier })),
      authenticate,
    ),
  );

  app.use(
    '/api/v1/internal/cron',
    cronRoutes(createCronController(createCronService({ prisma, notifier })), env.CRON_SECRET),
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
