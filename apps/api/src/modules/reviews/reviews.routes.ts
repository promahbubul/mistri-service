import { createReviewBodySchema, idSchema } from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { validate } from '../../middlewares/validate.ts';

import type { ReviewsController } from './reviews.controller.ts';

/** Mounted at /api/v1/bookings (POST /bookings/:id/review). Reading reviews: GET /workers/:id/reviews. */
export function reviewRoutes(controller: ReviewsController, authenticate: Authenticate): Router {
  const router = Router();
  router.post(
    '/:id/review',
    authenticate(),
    authorize('CUSTOMER'),
    validate({ params: z.object({ id: idSchema }), body: createReviewBodySchema }),
    controller.create,
  );
  return router;
}
