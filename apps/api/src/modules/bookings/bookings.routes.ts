import {
  adminListBookingsQuerySchema,
  createBookingBodySchema,
  idSchema,
  listBookingsQuerySchema,
} from '@mistri/shared';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { BookingsController } from './bookings.controller.ts';

/** Mounted at /api/v1/bookings. */
export function bookingRoutes(controller: BookingsController, authenticate: Authenticate): Router {
  const router = Router();
  router.use(authenticate());
  router.post(
    '/',
    authorize('CUSTOMER'),
    // Each booking checks its photos on Cloudinary.
    rateLimitPerIp({ windowMinutes: 60, limit: 20 }),
    validate({ body: createBookingBodySchema }),
    controller.create,
  );
  router.get(
    '/',
    authorize('CUSTOMER', 'WORKER'),
    validate({ query: listBookingsQuerySchema }),
    controller.list,
  );
  router.get('/:id', validate({ params: z.object({ id: idSchema }) }), controller.get);
  return router;
}

/** Mounted at /api/v1/admin/bookings (ADMIN). */
export function adminBookingRoutes(
  controller: BookingsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.use(authenticate(), authorize('ADMIN'));
  router.get('/', validate({ query: adminListBookingsQuerySchema }), controller.adminList);
  return router;
}
