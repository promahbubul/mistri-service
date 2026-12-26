import {
  STAFF_ROLES,
  adminResetPasswordBodySchema,
  adminUpdateCustomerBodySchema,
  adminCreateCustomerBodySchema,
  adminListCustomersQuerySchema,
  changePasswordBodySchema,
  deleteMeBodySchema,
  idSchema,
  updateMeBodySchema,
} from '../../contracts/index.ts';
import { Router } from 'express';
import { z } from 'zod';

import { authorize, type Authenticate } from '../../middlewares/authenticate.ts';
import { rateLimitPerIp } from '../../middlewares/rate-limit.ts';
import { validate } from '../../middlewares/validate.ts';

import type { createUsersController } from './users.controller.ts';

type UsersController = ReturnType<typeof createUsersController>;

/** Mounted at /api/v1/me. GET and the password change stay open while mustChangePassword is set. */
export function meRoutes(controller: UsersController, authenticate: Authenticate): Router {
  const router = Router();
  const passwordOnly = authenticate({ allowMustChangePassword: true });
  router.get('/', passwordOnly, controller.getMe);
  router.patch('/', authenticate(), validate({ body: updateMeBodySchema }), controller.updateMe);
  router.post(
    '/password',
    passwordOnly,
    // Guessing the current password with a stolen access token is limited too.
    rateLimitPerIp({ windowMinutes: 15, limit: 10 }),
    validate({ body: changePasswordBodySchema }),
    controller.changePassword,
  );
  router.delete(
    '/',
    authenticate(),
    // Guessing the password with a stolen access token is limited, as for the password change.
    rateLimitPerIp({ windowMinutes: 15, limit: 10 }),
    validate({ body: deleteMeBodySchema }),
    controller.deleteMe,
  );
  return router;
}

/** Mounted at /api/v1/admin/users. GET lists customers (workers: /admin/workers). */
export function adminUserRoutes(controller: UsersController, authenticate: Authenticate): Router {
  const router = Router();
  router.use(authenticate(), authorize(...STAFF_ROLES));
  router.get(
    '/',
    validate({ query: adminListCustomersQuerySchema }),
    controller.adminListCustomers,
  );
  router.post(
    '/',
    validate({ body: adminCreateCustomerBodySchema }),
    controller.adminCreateCustomer,
  );
  router.get('/:id', validate({ params: z.object({ id: idSchema }) }), controller.adminGetCustomer);
  router.patch(
    '/:id',
    validate({ params: z.object({ id: idSchema }), body: adminUpdateCustomerBodySchema }),
    controller.adminUpdateCustomer,
  );
  router.post(
    '/:id/reset-password',
    validate({ params: z.object({ id: idSchema }), body: adminResetPasswordBodySchema }),
    controller.adminResetPassword,
  );
  return router;
}
