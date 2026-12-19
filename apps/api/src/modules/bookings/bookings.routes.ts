import {
  STAFF_ROLES,
  adminCompleteBookingBodySchema,
  adminCreateBookingBodySchema,
  adminListBookingsQuerySchema,
  adminUpdateBookingBodySchema,
  assignBookingBodySchema,
  assignCandidatesQuerySchema,
  bookingReasonBodySchema,
  completeBookingBodySchema,
  confirmBookingBodySchema,
  createBookingBodySchema,
  emptyBookingActionBodySchema,
  idSchema,
  listBookingsQuerySchema,
  resolveBookingBodySchema,
  startBookingBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { BookingActionsController } from './booking-actions.controller.ts';
import type { BookingsController } from './bookings.controller.ts';

const params = z.object({ id: idSchema });

/** Mounted at /api/v1/bookings. */
export function bookingRoutes(
  controller: BookingsController,
  actions: BookingActionsController,
  authenticate: Authenticate,
): Router {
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
  router.get('/:id', validate({ params }), controller.get);
  // Status changes; who may take which is in booking-transitions.ts (409 otherwise).
  router.post(
    '/:id/cancel',
    authorize('CUSTOMER', ...STAFF_ROLES),
    validate({ params, body: bookingReasonBodySchema }),
    actions.cancel,
  );
  const worker = authorize('WORKER');
  router.post(
    '/:id/accept',
    worker,
    validate({ params, body: emptyBookingActionBodySchema }),
    actions.accept,
  );
  router.post(
    '/:id/reject',
    worker,
    validate({ params, body: bookingReasonBodySchema }),
    actions.reject,
  );
  router.post(
    '/:id/start',
    worker,
    validate({ params, body: startBookingBodySchema }),
    actions.start,
  );
  router.post(
    '/:id/complete',
    worker,
    validate({ params, body: completeBookingBodySchema }),
    actions.complete,
  );
  router.post(
    '/:id/confirm',
    authorize('CUSTOMER', ...STAFF_ROLES),
    validate({ params, body: confirmBookingBodySchema }),
    actions.confirm,
  );
  router.post(
    '/:id/dispute',
    authorize('CUSTOMER'),
    validate({ params, body: bookingReasonBodySchema }),
    actions.dispute,
  );
  return router;
}

/** Mounted at /api/v1/admin/bookings (ADMIN). */
export function adminBookingRoutes(
  controller: BookingsController,
  actions: BookingActionsController,
  authenticate: Authenticate,
): Router {
  const router = Router();
  router.use(authenticate(), authorize(...STAFF_ROLES));
  router.get('/', validate({ query: adminListBookingsQuerySchema }), controller.adminList);
  router.post('/', validate({ body: adminCreateBookingBodySchema }), controller.adminCreate);
  router.patch('/:id', validate({ params, body: adminUpdateBookingBodySchema }), actions.update);
  // The worker's steps, taken by the admin for a worker who answers by phone.
  router.post(
    '/:id/accept',
    validate({ params, body: emptyBookingActionBodySchema }),
    actions.accept,
  );
  router.post(
    '/:id/start',
    validate({ params, body: emptyBookingActionBodySchema }),
    actions.startFor,
  );
  router.post(
    '/:id/complete',
    validate({ params, body: adminCompleteBookingBodySchema }),
    actions.completeFor,
  );
  router.get(
    '/:id/candidates',
    validate({ params, query: assignCandidatesQuerySchema }),
    actions.candidates,
  );
  router.post('/:id/assign', validate({ params, body: assignBookingBodySchema }), actions.assign);
  router.post(
    '/:id/unassign',
    validate({ params, body: bookingReasonBodySchema }),
    actions.unassign,
  );
  router.post(
    '/:id/resolve',
    validate({ params, body: resolveBookingBodySchema }),
    actions.resolve,
  );
  return router;
}
