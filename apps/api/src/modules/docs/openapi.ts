import {
  accessBlockSchema,
  accessSettingsSchema,
  adminCreateCustomerBodySchema,
  adminCreateCustomerResponseSchema,
  adminCreateWorkerBodySchema,
  adminCreateWorkerResponseSchema,
  adminListAccessBlocksQuerySchema,
  contactSettingsSchema,
  createAccessBlockBodySchema,
  supportContactSchema,
  ORDER_ACTIONS,
  ORDER_ACTION_ROUTES,
  adminListOrdersQuerySchema,
  adminOrderDetailSchema,
  adminOrderSchema,
  orderNoteBodySchema,
  reviewOrderPaymentBodySchema,
  cancelOrderBodySchema,
  createOrderBodySchema,
  listOrdersQuerySchema,
  orderDetailSchema,
  orderSchema,
  resubmitOrderPaymentBodySchema,
  adminListProductsQuerySchema,
  adminProductSchema,
  createProductBodySchema,
  listProductsQuerySchema,
  productSchema,
  shopSettingsSchema,
  updateProductBodySchema,
  updateShopSettingsBodySchema,
  REPORT_CONTENT_TYPES,
  REPORT_MAX_ROWS,
  reportParamsSchema,
  reportQuerySchema,
  adminListAuditLogsQuerySchema,
  adminListSmsLogsQuerySchema,
  sendTestSmsBodySchema,
  smsLogSchema,
  smsSettingsSchema,
  smsApiKeyResponseSchema,
  checkSmsSettingsBodySchema,
  smsCheckResultSchema,
  smsSummarySchema,
  updateSmsSettingsBodySchema,
  adminStatsSchema,
  auditLogSchema,
  adminComplaintSchema,
  adminListContactMessagesQuerySchema,
  contactMessageReceiptSchema,
  contactMessageSchema,
  createContactMessageBodySchema,
  updateContactMessageBodySchema,
  adminListComplaintsQuerySchema,
  complaintSchema,
  createComplaintBodySchema,
  listComplaintsQuerySchema,
  updateComplaintBodySchema,
  listNotificationsQuerySchema,
  markAllReadResultSchema,
  notificationSchema,
  notificationsResponseSchema,
  pushTokenParamsSchema,
  registerPushTokenBodySchema,
  unreadCountSchema,
  createSettlementBodySchema,
  paymentAccountsSchema,
  reviewSettlementBodySchema,
  settlementSchema,
  adminSettlementSchema,
  adminAreaSchema,
  adminCommissionSchema,
  adminCommissionsResponseSchema,
  adminListCommissionsQuerySchema,
  commissionSettingsSchema,
  commissionsResponseSchema,
  listCommissionsQuerySchema,
  updateCommissionSettingsBodySchema,
  waiveCommissionBodySchema,
  adminListBookingsQuerySchema,
  ON_BEHALF_ACTIONS,
  adminListReviewsQuerySchema,
  adminReviewSchema,
  adminUpdateReviewBodySchema,
  announcementResultSchema,
  sendAnnouncementBodySchema,
  adminCompleteBookingBodySchema,
  adminCreateBookingBodySchema,
  adminUpdateBookingBodySchema,
  adminUpdateOrderBodySchema,
  onBehalfActionPath,
  adminListWorkersQuerySchema,
  adminCustomerSchema,
  adminListCustomersQuerySchema,
  adminResetPasswordBodySchema,
  adminResetPasswordResponseSchema,
  adminSkillSchema,
  adminWorkerSchema,
  adminUpdateWorkerBodySchema,
  adminUpdateCustomerBodySchema,
  staffMemberSchema,
  createStaffBodySchema,
  createStaffResponseSchema,
  updateStaffBodySchema,
  applyWorkerBodySchema,
  areaSchema,
  assignBookingBodySchema,
  assignCandidateSchema,
  assignCandidatesQuerySchema,
  bookingReasonBodySchema,
  bookingSchema,
  bookingSummarySchema,
  catalogIdSchema,
  completeBookingBodySchema,
  confirmBookingBodySchema,
  createAreaBodySchema,
  createBookingBodySchema,
  createReviewBodySchema,
  createPortfolioItemBodySchema,
  createSkillBodySchema,
  authTokensResponseSchema,
  changePasswordBodySchema,
  deleteMeBodySchema,
  dataResponse,
  emptyBookingActionBodySchema,
  earningsQuerySchema,
  earningsResponseSchema,
  errorResponseSchema,
  idSchema,
  listBookingsQuerySchema,
  listWorkerReviewsQuerySchema,
  listWorkersQuerySchema,
  loginBodySchema,
  logoutBodySchema,
  meResponseSchema,
  myWorkerProfileSchema,
  paginatedResponse,
  portfolioItemSchema,
  refreshBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  sendOtpBodySchema,
  sendOtpResponseSchema,
  resolveBookingBodySchema,
  reviewSchema,
  signUploadBodySchema,
  signUploadResponseSchema,
  skillSchema,
  startBookingBodySchema,
  updateAreaBodySchema,
  updateAvailabilityBodySchema,
  updateMeBodySchema,
  updateSkillBodySchema,
  updateWorkerProfileBodySchema,
  workerCardSchema,
  workerDashboardSchema,
  workerProfileSchema,
  workerCertificateResponseSchema,
  workerNidResponseSchema,
  workerReasonBodySchema,
  workerReviewsResponseSchema,
} from '../../contracts/index.ts';
import {
  createApiRegistry,
  generateOpenApiDocument,
  type OpenApiDocument,
} from '../../contracts/openapi.ts';

import { listSettlementsQuerySchema } from '../settlements/settlements.service.ts';
import { z } from 'zod';

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 503;

const ERROR_DESCRIPTIONS: Record<ErrorStatus, string> = {
  400: 'Validation error (`VALIDATION_ERROR`, details per field)',
  401: 'Not signed in or the session ended (`UNAUTHENTICATED`, `INVALID_CREDENTIALS`)',
  403: 'Not allowed (`FORBIDDEN`, `USER_BLOCKED`, or `mustChangePassword` is set)',
  404: 'Not found (`NOT_FOUND`)',
  409: 'Conflicts with the current state',
  413: 'Body larger than 1 MB',
  429: 'Too many attempts (`RATE_LIMITED`, `ACCOUNT_LOCKED`)',
  503: 'The database does not answer',
};

const json = (schema: z.ZodType) => ({ 'application/json': { schema } });

function errors(...statuses: ErrorStatus[]) {
  return Object.fromEntries(
    statuses.map((status) => [
      status,
      { description: ERROR_DESCRIPTIONS[status], content: json(errorResponseSchema) },
    ]),
  );
}

const ok = (description: string, schema: z.ZodType) => ({
  description,
  content: json(dataResponse(schema)),
});

const MOBILE_HEADER = z.object({
  'x-client': z.literal('mobile').optional().meta({
    description: 'Mobile apps send `mobile` to get the refresh token in the body (web: cookie).',
  }),
});

const bearer = [{ bearerAuth: [] }];

/** OpenAPI 3.1 for every route the API serves. Add each new route here with its module. */
export function buildOpenApiDocument(): OpenApiDocument {
  const registry = createApiRegistry();

  // Health: mounted at the root, outside /api/v1.
  const healthSchema = z.object({ status: z.literal('ok') });
  registry.registerPath({
    method: 'get',
    path: '/health',
    tags: ['health'],
    summary: 'Liveness: the process is up (root path, not under /api/v1)',
    servers: [{ url: '/' }],
    responses: { 200: ok('OK', healthSchema) },
  });
  registry.registerPath({
    method: 'get',
    path: '/ready',
    tags: ['health'],
    summary: 'Readiness: the database answers (root path, not under /api/v1)',
    servers: [{ url: '/' }],
    responses: { 200: ok('OK', healthSchema), ...errors(503) },
  });

  // Auth
  registry.registerPath({
    method: 'post',
    path: '/auth/otp',
    tags: ['auth'],
    summary:
      'Ask for an OTP before sign-up or a forgotten password (decision 0007: none is sent yet)',
    request: { body: { content: json(sendOtpBodySchema) } },
    responses: {
      200: ok('The phone can be used for this; type the OTP next', sendOtpResponseSchema),
      ...errors(400, 404, 409, 429),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/password/reset',
    tags: ['auth'],
    summary: 'Set a new password with the OTP and sign in (every other session ends)',
    request: { headers: MOBILE_HEADER, body: { content: json(resetPasswordBodySchema) } },
    responses: {
      200: ok('Signed in with the new password', authTokensResponseSchema),
      ...errors(400, 403, 404, 429),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/register',
    tags: ['auth'],
    summary: 'Create a CUSTOMER account and sign in',
    request: { headers: MOBILE_HEADER, body: { content: json(registerBodySchema) } },
    responses: {
      201: ok(
        'Signed in; refresh token in the cookie (and body for mobile)',
        authTokensResponseSchema,
      ),
      ...errors(400, 409, 429),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/login',
    tags: ['auth'],
    summary: 'Sign in with phone and password',
    request: { headers: MOBILE_HEADER, body: { content: json(loginBodySchema) } },
    responses: { 200: ok('Signed in', authTokensResponseSchema), ...errors(400, 401, 403, 429) },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/refresh',
    tags: ['auth'],
    summary: 'Rotate the refresh token (mobile: body, web: the mistri_rt cookie)',
    request: { headers: MOBILE_HEADER, body: { content: json(refreshBodySchema) } },
    responses: { 200: ok('New tokens', authTokensResponseSchema), ...errors(400, 401, 403, 429) },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/logout',
    tags: ['auth'],
    summary: 'End this session and clear the cookie',
    request: { body: { content: json(logoutBodySchema) } },
    responses: { 204: { description: 'Signed out' }, ...errors(400) },
  });

  // Me
  registry.registerPath({
    method: 'get',
    path: '/me',
    tags: ['me'],
    summary: 'The signed-in user (allowed while mustChangePassword is set)',
    security: bearer,
    responses: { 200: ok('The user', meResponseSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/me',
    tags: ['me'],
    summary: 'Update the name',
    security: bearer,
    request: { body: { content: json(updateMeBodySchema) } },
    responses: { 200: ok('The updated user', meResponseSchema), ...errors(400, 401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/me/password',
    tags: ['me'],
    summary: 'Change the password: every other session ends, this device gets new tokens',
    security: bearer,
    request: { headers: MOBILE_HEADER, body: { content: json(changePasswordBodySchema) } },
    responses: { 200: ok('New tokens', authTokensResponseSchema), ...errors(400, 401, 403, 429) },
  });
  registry.registerPath({
    method: 'delete',
    path: '/me',
    tags: ['me'],
    summary:
      'Delete my account (asks the password): name, phone, photo and password are wiped, every session ends; bookings and money records stay. 409 ACCOUNT_HAS_OPEN_WORK while a booking, order or commission due is open; staff get 403',
    security: bearer,
    request: { body: { content: json(deleteMeBodySchema) } },
    responses: { 204: { description: 'Deleted' }, ...errors(400, 401, 403, 409, 429) },
  });

  // Admin
  registry.registerPath({
    method: 'get',
    path: '/admin/users',
    tags: ['admin'],
    summary: 'Customers, newest first; `q` matches name or phone (ADMIN)',
    security: bearer,
    request: { query: adminListCustomersQuerySchema },
    responses: {
      200: {
        description: 'One page of customers',
        content: json(paginatedResponse(adminCustomerSchema)),
      },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/users',
    tags: ['admin'],
    summary: 'Open a customer account (no OTP or sign-up limit); one-time password (ADMIN)',
    security: bearer,
    request: { body: { content: json(adminCreateCustomerBodySchema) } },
    responses: {
      201: ok('The account and its temporary password', adminCreateCustomerResponseSchema),
      ...errors(400, 401, 403, 409),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/users/{id}/reset-password',
    tags: ['admin'],
    summary: 'Forgotten password: a typed or generated password, shown once (staff)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(adminResetPasswordBodySchema) },
    },
    responses: {
      200: ok('The temporary password', adminResetPasswordResponseSchema),
      ...errors(400, 401, 403, 404),
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/admin/users/{id}',
    tags: ['admin'],
    summary:
      "A customer's name, photo, block and (ADMIN only) phone number, audit logged (ADMIN, MANAGER)",
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(adminUpdateCustomerBodySchema) },
    },
    responses: {
      200: ok('The customer', adminCustomerSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/users/{id}',
    tags: ['admin'],
    summary: 'One customer (ADMIN, MANAGER)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The customer', adminCustomerSchema), ...errors(400, 401, 403, 404) },
  });

  // Staff (contracts/staff.ts)
  registry.registerPath({
    method: 'get',
    path: '/admin/staff',
    tags: ['admin'],
    summary: 'Admins and managers (ADMIN)',
    security: bearer,
    responses: { 200: ok('The staff', z.array(staffMemberSchema)), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/staff',
    tags: ['admin'],
    summary: 'Add a manager or admin; a customer is promoted, else a one-time password (ADMIN)',
    security: bearer,
    request: { body: { content: json(createStaffBodySchema) } },
    responses: {
      201: ok('The staff member', createStaffResponseSchema),
      ...errors(400, 401, 403, 409),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/staff/{id}',
    tags: ['admin'],
    summary: 'Role, status or name; never yourself or the last admin; null once a customer (ADMIN)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(updateStaffBodySchema) },
    },
    responses: {
      200: ok('The staff member, null when back to customer', staffMemberSchema.nullable()),
      ...errors(400, 401, 403, 404, 409),
    },
  });

  // Catalog
  registry.registerPath({
    method: 'get',
    path: '/skills',
    tags: ['catalog'],
    summary: 'Active skills in display order (public, cached 5 minutes)',
    responses: { 200: ok('Skills', z.array(skillSchema)) },
  });
  registry.registerPath({
    method: 'get',
    path: '/areas',
    tags: ['catalog'],
    summary: 'Active areas, flat; build the tree with buildAreaTree (public, cached 5 minutes)',
    responses: { 200: ok('Areas', z.array(areaSchema)) },
  });

  const catalogParams = z.object({ id: catalogIdSchema });
  registry.registerPath({
    method: 'get',
    path: '/admin/skills',
    tags: ['admin'],
    summary: 'Every skill, hidden ones and commission rates included (ADMIN)',
    security: bearer,
    responses: { 200: ok('Skills', z.array(adminSkillSchema)), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/skills',
    tags: ['admin'],
    summary: 'Add a skill (ADMIN)',
    security: bearer,
    request: { body: { content: json(createSkillBodySchema) } },
    responses: {
      201: ok('The new skill', adminSkillSchema),
      ...errors(400, 401, 403, 409),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/skills/{id}',
    tags: ['admin'],
    summary: 'Edit a skill; the slug cannot change (ADMIN, audit logged)',
    security: bearer,
    request: { params: catalogParams, body: { content: json(updateSkillBodySchema) } },
    responses: {
      200: ok('The updated skill', adminSkillSchema),
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/admin/skills/{id}',
    tags: ['admin'],
    summary: 'Delete a skill nobody has used; 409 CONFLICT otherwise, hide it then (ADMIN)',
    security: bearer,
    request: { params: catalogParams },
    responses: { 204: { description: 'Deleted' }, ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'delete',
    path: '/admin/areas/{id}',
    tags: ['admin'],
    summary: 'Delete an unused area with nothing inside it; 409 CONFLICT otherwise (ADMIN)',
    security: bearer,
    request: { params: catalogParams },
    responses: { 204: { description: 'Deleted' }, ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'delete',
    path: '/admin/products/{id}',
    tags: ['admin'],
    summary: 'Delete a product never ordered, with its photos; 409 CONFLICT otherwise (ADMIN)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 204: { description: 'Deleted' }, ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/reviews',
    tags: ['admin'],
    summary: 'Every review, newest first, hidden ones included (ADMIN)',
    security: bearer,
    request: { query: adminListReviewsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(adminReviewSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/reviews/{id}',
    tags: ['admin'],
    summary: 'Hide a review from the public and the rating, or show it again (ADMIN, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(adminUpdateReviewBodySchema) },
    },
    responses: { 200: ok('The review', adminReviewSchema), ...errors(400, 401, 403, 404) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/notifications',
    tags: ['admin'],
    summary: 'A notice to every active customer, worker or both (ADMIN only, audit logged)',
    security: bearer,
    request: { body: { content: json(sendAnnouncementBodySchema) } },
    responses: {
      201: ok('How many users got it', announcementResultSchema),
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/areas',
    tags: ['admin'],
    summary: 'Every area, hidden ones included (ADMIN)',
    security: bearer,
    responses: { 200: ok('Areas', z.array(adminAreaSchema)), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/areas',
    tags: ['admin'],
    summary: 'Add an area under an allowed parent (AREA_PARENT_TYPES) (ADMIN)',
    security: bearer,
    request: { body: { content: json(createAreaBodySchema) } },
    responses: {
      201: ok('The new area', adminAreaSchema),
      ...errors(400, 401, 403, 409),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/areas/{id}',
    tags: ['admin'],
    summary: 'Rename or hide an area; type and parent cannot change (ADMIN, audit logged)',
    security: bearer,
    request: { params: catalogParams, body: { content: json(updateAreaBodySchema) } },
    responses: {
      200: ok('The updated area', adminAreaSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });

  // Uploads
  registry.registerPath({
    method: 'post',
    path: '/uploads/sign',
    tags: ['uploads'],
    summary:
      'Sign a direct upload to Cloudinary: POST `fields` + `file` to `uploadUrl`, then send `key` where the file is used',
    security: bearer,
    request: { body: { content: json(signUploadBodySchema) } },
    responses: {
      200: ok('Signed upload (valid 5 minutes)', signUploadResponseSchema),
      ...errors(400, 401, 403, 429, 503),
    },
  });

  // Workers: the signed-in worker's own profile
  registry.registerPath({
    method: 'post',
    path: '/workers/apply',
    tags: ['workers'],
    summary:
      'Apply as a worker (CUSTOMER), or re-apply after a rejection: 201 new, 200 re-applied (NID encrypted)',
    security: bearer,
    request: { body: { content: json(applyWorkerBodySchema) } },
    responses: {
      201: ok('The application (PENDING_VERIFICATION)', myWorkerProfileSchema),
      200: ok('Re-applied after a rejection', myWorkerProfileSchema),
      ...errors(400, 401, 403, 409, 429, 503),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/workers/me',
    tags: ['workers'],
    summary: 'The signed-in worker, in any status (WORKER)',
    security: bearer,
    responses: { 200: ok('The worker', myWorkerProfileSchema), ...errors(401, 403, 404) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/workers/me',
    tags: ['workers'],
    summary: 'Edit the profile, skills and areas; no new review (WORKER, not BLOCKED)',
    security: bearer,
    request: { body: { content: json(updateWorkerProfileBodySchema) } },
    responses: {
      200: ok('The updated worker', myWorkerProfileSchema),
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/workers/me/availability',
    tags: ['workers'],
    summary: 'Online, busy or on leave (APPROVED workers only, else WORKER_NOT_APPROVED)',
    security: bearer,
    request: { body: { content: json(updateAvailabilityBodySchema) } },
    responses: {
      200: ok('The updated worker', myWorkerProfileSchema),
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/workers/me/portfolio',
    tags: ['workers'],
    summary: 'Add an uploaded PORTFOLIO photo or video (PORTFOLIO_LIMIT_REACHED at the limit)',
    security: bearer,
    request: { body: { content: json(createPortfolioItemBodySchema) } },
    responses: {
      201: ok('The new item', portfolioItemSchema),
      ...errors(400, 401, 403, 404, 409, 503),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/workers/me/portfolio/{id}',
    tags: ['workers'],
    summary: 'Delete a portfolio item and its file',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 204: { description: 'Deleted' }, ...errors(400, 401, 403, 404) },
  });

  registry.registerPath({
    method: 'get',
    path: '/workers/me/dashboard',
    tags: ['workers'],
    summary: 'The four dashboard cards; poll every 30 seconds (APPROVED workers only)',
    security: bearer,
    responses: { 200: ok('The dashboard', workerDashboardSchema), ...errors(401, 403, 404) },
  });
  registry.registerPath({
    method: 'get',
    path: '/workers/me/earnings',
    tags: ['workers'],
    summary:
      'Earnings by Dhaka day range (default: this month), per month, and commission payments sent',
    security: bearer,
    request: { query: earningsQuerySchema },
    responses: {
      200: ok('Earnings', earningsResponseSchema),
      ...errors(400, 401, 403, 404),
    },
  });

  // Workers: public search and profile (no login, APPROVED workers only)
  registry.registerPath({
    method: 'get',
    path: '/workers',
    tags: ['workers'],
    summary:
      'Search approved workers; `area` includes its sub-areas, pass `meta.nextCursor` back as `cursor`',
    request: { query: listWorkersQuerySchema },
    responses: {
      200: {
        description: 'One page of workers',
        content: json(paginatedResponse(workerCardSchema)),
      },
      ...errors(400),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/workers/{id}',
    tags: ['workers'],
    summary: 'Public profile of an approved worker (404 otherwise)',
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The worker', workerProfileSchema), ...errors(400, 404) },
  });
  registry.registerPath({
    method: 'get',
    path: '/workers/{id}/reviews',
    tags: ['workers'],
    summary: 'Reviews, newest first, with the star breakdown (customer first name only)',
    request: { params: z.object({ id: idSchema }), query: listWorkerReviewsQuerySchema },
    responses: {
      200: { description: 'One page of reviews', content: json(workerReviewsResponseSchema) },
      ...errors(400, 404),
    },
  });

  // Admin: workers (status rules: worker-status.ts)
  const workerParams = z.object({ id: idSchema });
  registry.registerPath({
    method: 'get',
    path: '/admin/workers',
    tags: ['admin'],
    summary: 'Workers in any status, newest first; `q` matches name, phone or worker code (ADMIN)',
    security: bearer,
    request: { query: adminListWorkersQuerySchema },
    responses: {
      200: {
        description: 'One page of workers',
        content: json(paginatedResponse(adminWorkerSchema)),
      },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/workers/{id}',
    tags: ['admin'],
    summary: 'One worker with the phone number, never the NID (ADMIN)',
    security: bearer,
    request: { params: workerParams },
    responses: { 200: ok('The worker', adminWorkerSchema), ...errors(400, 401, 403, 404) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/workers/{id}',
    tags: ['admin'],
    summary:
      "Edit a worker's name, photo and profile; phone and NID for an ADMIN only. Audit logged (ADMIN, MANAGER)",
    security: bearer,
    request: { params: workerParams, body: { content: json(adminUpdateWorkerBodySchema) } },
    responses: {
      200: ok('The worker', adminWorkerSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/workers',
    tags: ['admin'],
    summary: 'Apply for a worker, with a new account when the phone has none (ADMIN, MANAGER)',
    security: bearer,
    request: { body: { content: json(adminCreateWorkerBodySchema) } },
    responses: {
      201: ok('The worker, waiting for approval', adminCreateWorkerResponseSchema),
      ...errors(400, 401, 403, 409, 503),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/workers/{id}/portfolio',
    tags: ['admin'],
    summary: "Add a photo or video to a worker's portfolio (ADMIN, MANAGER)",
    security: bearer,
    request: { params: workerParams, body: { content: json(createPortfolioItemBodySchema) } },
    responses: {
      201: ok('The item', portfolioItemSchema),
      ...errors(400, 401, 403, 404, 409, 503),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/admin/workers/{id}/portfolio/{itemId}',
    tags: ['admin'],
    summary: "Delete one of a worker's portfolio items (ADMIN, MANAGER)",
    security: bearer,
    request: { params: workerParams.extend({ itemId: idSchema }) },
    responses: { 204: { description: 'Deleted' }, ...errors(400, 401, 403, 404) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/workers/{id}/nid',
    tags: ['admin'],
    summary: 'The NID number and 5-minute image links (ADMIN, every view audit logged)',
    security: bearer,
    request: { params: workerParams },
    responses: {
      200: ok('The NID', workerNidResponseSchema),
      ...errors(400, 401, 403, 404, 503),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/workers/{id}/certificate',
    tags: ['admin'],
    summary: "An engineer's degree certificate as a 5-minute link (ADMIN, every view audit logged)",
    security: bearer,
    request: { params: workerParams },
    responses: {
      200: ok('The certificate', workerCertificateResponseSchema),
      ...errors(400, 401, 403, 404, 503),
    },
  });
  const workerActions = [
    ['approve', 'Approve: sets the M247 code on first approval (ADMIN)', false],
    ['unblock', 'Undo a block: the login works again, approval is needed again (ADMIN)', false],
    ['reinstate', 'Reinstate a suspended worker (ADMIN)', false],
    ['reject', 'Reject the application with a reason shown to the worker (ADMIN)', true],
    ['suspend', 'Suspend with a reason; the worker goes OFFLINE (ADMIN)', true],
    ['block', 'Block with a reason; the login is blocked too (ADMIN)', true],
  ] as const;
  for (const [action, summary, needsReason] of workerActions) {
    registry.registerPath({
      method: 'post',
      path: `/admin/workers/{id}/${action}`,
      tags: ['admin'],
      summary: `${summary}. 409 when the current status does not allow it`,
      security: bearer,
      request: {
        params: workerParams,
        ...(needsReason ? { body: { content: json(workerReasonBodySchema) } } : {}),
      },
      responses: {
        200: ok('The updated worker', adminWorkerSchema),
        ...errors(400, 401, 403, 404, 409),
      },
    });
  }

  // Bookings
  registry.registerPath({
    method: 'post',
    path: '/bookings',
    tags: ['bookings'],
    summary: 'Book a job (CUSTOMER): PENDING until the admin assigns a worker',
    security: bearer,
    request: { body: { content: json(createBookingBodySchema) } },
    responses: {
      201: ok('The new booking', bookingSchema),
      ...errors(400, 401, 403, 429, 503),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/bookings',
    tags: ['bookings'],
    summary: "The caller's bookings: a customer's own, a worker's assigned (newest first)",
    security: bearer,
    request: { query: listBookingsQuerySchema },
    responses: {
      200: {
        description: 'One page of bookings',
        content: json(paginatedResponse(bookingSummarySchema)),
      },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/bookings/{id}',
    tags: ['bookings'],
    summary: 'One booking with photos, timeline and the actions the caller may take',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 404) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/bookings',
    tags: ['admin'],
    summary: 'Every booking, newest first; `q` = booking number or customer phone (ADMIN)',
    security: bearer,
    request: { query: adminListBookingsQuerySchema },
    responses: {
      200: {
        description: 'One page of bookings',
        content: json(paginatedResponse(bookingSummarySchema)),
      },
      ...errors(400, 401, 403),
    },
  });

  const bookingParams = z.object({ id: idSchema });
  registry.registerPath({
    method: 'post',
    path: '/admin/bookings',
    tags: ['admin'],
    summary: 'A booking taken by phone for an active customer; no lead time (ADMIN, audit logged)',
    security: bearer,
    request: { body: { content: json(adminCreateBookingBodySchema) } },
    responses: { 201: ok('The booking', bookingSchema), ...errors(400, 401, 403) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/bookings/{id}',
    tags: ['admin'],
    summary:
      'Correct the place, work, time or bill as far as the status allows; 409 WORKER_SCHEDULE_CLASH if the worker is busy then (ADMIN, audit logged)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(adminUpdateBookingBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });
  for (const action of ON_BEHALF_ACTIONS) {
    registry.registerPath({
      method: 'post',
      path: onBehalfActionPath(action, '{id}'),
      tags: ['admin'],
      summary: `${action} for a worker who answers by phone, without photos (ADMIN, audit logged)`,
      security: bearer,
      request: {
        params: bookingParams,
        body: {
          content: json(
            action === 'COMPLETE' ? adminCompleteBookingBodySchema : emptyBookingActionBodySchema,
          ),
        },
      },
      responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
    });
  }

  // Booking status changes (rules: booking-transitions.ts; 409 BOOKING_STATUS_CONFLICT otherwise)
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/cancel',
    tags: ['bookings'],
    summary: 'Cancel with a reason (CUSTOMER before work starts, ADMIN also later)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(bookingReasonBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/bookings/{id}/candidates',
    tags: ['admin'],
    summary: 'Workers to assign: requested first, then in area, free, online, best rated (ADMIN)',
    security: bearer,
    request: { params: bookingParams, query: assignCandidatesQuerySchema },
    responses: {
      200: ok('Candidates', z.array(assignCandidateSchema)),
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/bookings/{id}/assign',
    tags: ['admin'],
    summary: 'Assign an approved worker with the skill; 409 WORKER_SCHEDULE_CLASH if busy (ADMIN)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(assignBookingBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/bookings/{id}/unassign',
    tags: ['admin'],
    summary: 'Take the worker off with a reason; back to PENDING (ADMIN)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(bookingReasonBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });

  // Booking: the assigned worker's steps
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/accept',
    tags: ['bookings'],
    summary: 'Accept an assigned job; contacts become visible (WORKER, APPROVED)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(emptyBookingActionBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/reject',
    tags: ['bookings'],
    summary: 'Turn down an assigned job with a reason; back to PENDING for the admin (WORKER)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(bookingReasonBodySchema) } },
    responses: {
      204: { description: 'Rejected; the booking is no longer yours' },
      ...errors(400, 401, 403, 404, 409),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/start',
    tags: ['bookings'],
    summary: 'Start the work with BOOKING_BEFORE photos (WORKER, APPROVED)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(startBookingBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409, 503) },
  });
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/complete',
    tags: ['bookings'],
    summary:
      'Finish with the final bill and BOOKING_AFTER photos; the customer confirms next (WORKER)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(completeBookingBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409, 503) },
  });

  // Booking: the customer's answer, and the admin settling a dispute
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/confirm',
    tags: ['bookings'],
    summary:
      'Confirm the finished job and how the worker was paid; records the payment and the DUE commission (CUSTOMER or ADMIN)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(confirmBookingBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/dispute',
    tags: ['bookings'],
    summary: 'Report a problem with the finished job; the admin settles it (CUSTOMER)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(bookingReasonBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/bookings/{id}/resolve',
    tags: ['admin'],
    summary:
      'Settle a dispute for the worker: CONFIRMED with payment and commission; "job cancelled" is cancel (ADMIN)',
    security: bearer,
    request: { params: bookingParams, body: { content: json(resolveBookingBodySchema) } },
    responses: { 200: ok('The booking', bookingSchema), ...errors(400, 401, 403, 404, 409) },
  });

  // Reviews
  registry.registerPath({
    method: 'post',
    path: '/bookings/{id}/review',
    tags: ['bookings'],
    summary: 'Rate the worker once, within 30 days of CONFIRMED (CUSTOMER); 409 REVIEW_* otherwise',
    security: bearer,
    request: { params: bookingParams, body: { content: json(createReviewBodySchema) } },
    responses: { 201: ok('The review', reviewSchema), ...errors(400, 401, 403, 404, 409) },
  });

  // Commissions (decision 0004: the worker owes the platform per confirmed job)
  registry.registerPath({
    method: 'get',
    path: '/commissions',
    tags: ['commissions'],
    summary: "The worker's commissions; meta has all their dues and the overdue flag (WORKER)",
    security: bearer,
    request: { query: listCommissionsQuerySchema },
    responses: {
      200: { description: 'One page of commissions', content: json(commissionsResponseSchema) },
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/commissions',
    tags: ['admin'],
    summary: 'Every commission; meta totals cover the whole filter (ADMIN)',
    security: bearer,
    request: { query: adminListCommissionsQuerySchema },
    responses: {
      200: {
        description: 'One page of commissions',
        content: json(adminCommissionsResponseSchema),
      },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/commissions/{id}/waive',
    tags: ['admin'],
    summary: 'Waive a DUE commission with a reason; 409 COMMISSION_NOT_DUE otherwise (ADMIN)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(waiveCommissionBodySchema) },
    },
    responses: {
      200: ok('The commission', adminCommissionSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/settings/commission',
    tags: ['admin'],
    summary: 'Default rate, due limit and due days (ADMIN)',
    security: bearer,
    responses: { 200: ok('The settings', commissionSettingsSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/settings/commission',
    tags: ['admin'],
    summary:
      'Change any of the settings; only new commissions use a new rate (ADMIN, audit logged)',
    security: bearer,
    request: { body: { content: json(updateCommissionSettingsBodySchema) } },
    responses: { 200: ok('The settings', commissionSettingsSchema), ...errors(400, 401, 403) },
  });

  // Commission payments (decision 0004)
  registry.registerPath({
    method: 'post',
    path: '/commissions/settlements',
    tags: ['commissions'],
    summary:
      'Submit a commission payment with its TrxID; amount = sum of the chosen DUE commissions (WORKER)',
    security: bearer,
    request: { body: { content: json(createSettlementBodySchema) } },
    responses: {
      201: ok('The settlement (PENDING)', settlementSchema),
      ...errors(400, 401, 403, 404, 409, 429, 503),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/commissions/settlements',
    tags: ['commissions'],
    summary: "The worker's own payment submissions, newest first (WORKER)",
    security: bearer,
    request: { query: listSettlementsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(settlementSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/payment-accounts',
    tags: ['commissions'],
    summary: 'Platform accounts to send commission to; a missing method is not offered',
    security: bearer,
    responses: { 200: ok('The accounts', paymentAccountsSchema), ...errors(401) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/settlements',
    tags: ['admin'],
    summary: 'Payment submissions to check against the statements, newest first (ADMIN)',
    security: bearer,
    request: { query: listSettlementsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(adminSettlementSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/settlements/{id}',
    tags: ['admin'],
    summary: 'One payment submission (ADMIN)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: {
      200: ok('The settlement', adminSettlementSchema),
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/settlements/{id}/review',
    tags: ['admin'],
    summary: 'VERIFIED marks the commissions PAID; REJECTED needs a note (ADMIN, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(reviewSettlementBodySchema) },
    },
    responses: {
      200: ok('The settlement', adminSettlementSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });
  registry.registerPath({
    method: 'put',
    path: '/admin/settings/payment-accounts',
    tags: ['admin'],
    summary: 'Replace the platform payment accounts (ADMIN, audit logged)',
    security: bearer,
    request: { body: { content: json(paymentAccountsSchema) } },
    responses: { 200: ok('The accounts', paymentAccountsSchema), ...errors(400, 401, 403) },
  });

  // Notifications and push (Phase G). Every role; each user sees only their own.
  registry.registerPath({
    method: 'get',
    path: '/notifications',
    tags: ['notifications'],
    summary: 'My notifications, newest first; meta.unreadCount for the badge',
    security: bearer,
    request: { query: listNotificationsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(notificationsResponseSchema) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/notifications/unread-count',
    tags: ['notifications'],
    summary: 'Unread count; the app polls it every 30 seconds while open',
    security: bearer,
    responses: { 200: ok('The count', unreadCountSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/notifications/{id}/read',
    tags: ['notifications'],
    summary: "Mark one as read (already read is not an error); 404 for others' notifications",
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The notification', notificationSchema), ...errors(400, 401, 403, 404) },
  });
  registry.registerPath({
    method: 'post',
    path: '/notifications/read-all',
    tags: ['notifications'],
    summary: 'Mark all of mine as read',
    security: bearer,
    responses: { 200: ok('How many were marked', markAllReadResultSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/push-tokens',
    tags: ['notifications'],
    summary: 'Save this device for push; a token of another user moves to me; newest 5 kept',
    security: bearer,
    request: { body: { content: json(registerPushTokenBodySchema) } },
    responses: { 204: { description: 'Saved' }, ...errors(400, 401, 403) },
  });
  registry.registerPath({
    method: 'delete',
    path: '/push-tokens/{token}',
    tags: ['notifications'],
    summary: 'Forget this device on logout (URL-encode the token); unknown token is not an error',
    security: bearer,
    request: { params: pushTokenParamsSchema },
    responses: { 204: { description: 'Removed' }, ...errors(400, 401, 403) },
  });

  // Complaints (Phase G, decisions E1–E3). A booking DISPUTE also files one.
  registry.registerPath({
    method: 'post',
    path: '/complaints',
    tags: ['complaints'],
    summary: 'File a complaint, optionally about my booking (CUSTOMER, WORKER); 409 if one is open',
    security: bearer,
    request: { body: { content: json(createComplaintBodySchema) } },
    responses: { 201: ok('The complaint', complaintSchema), ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'get',
    path: '/complaints',
    tags: ['complaints'],
    summary: 'Complaints I filed, newest first (CUSTOMER, WORKER)',
    security: bearer,
    request: { query: listComplaintsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(complaintSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/complaints',
    tags: ['admin'],
    summary: 'Every complaint, newest first; userId = filed by or against (ADMIN)',
    security: bearer,
    request: { query: adminListComplaintsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(adminComplaintSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/complaints/{id}',
    tags: ['admin'],
    summary: 'One complaint (ADMIN, MANAGER)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: {
      200: ok('The complaint', adminComplaintSchema),
      ...errors(400, 401, 403, 404),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/complaints/{id}',
    tags: ['admin'],
    summary:
      'OPEN → IN_REVIEW → RESOLVED/REJECTED with a resolution; a DISPUTED booking closes only by resolve/cancel (ADMIN, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(updateComplaintBodySchema) },
    },
    responses: {
      200: ok('The complaint', adminComplaintSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });

  // Contact form: anyone may send; staff read and mark them.
  registry.registerPath({
    method: 'post',
    path: '/contact-messages',
    tags: ['contact'],
    summary: 'Send a message from the public contact form (no login, 5 per hour per IP)',
    request: { body: { content: json(createContactMessageBodySchema) } },
    responses: {
      201: ok('Received', contactMessageReceiptSchema),
      ...errors(400, 429),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/contact-messages',
    tags: ['admin'],
    summary: 'Contact form messages, newest first (ADMIN, MANAGER)',
    security: bearer,
    request: { query: adminListContactMessagesQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(contactMessageSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/contact-messages/{id}',
    tags: ['admin'],
    summary: 'Set NEW, READ or DONE; DONE records who and when (ADMIN, MANAGER, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(updateContactMessageBodySchema) },
    },
    responses: {
      200: ok('The message', contactMessageSchema),
      ...errors(400, 401, 403, 404),
    },
  });

  // Dashboard and audit trail (Phase G, decisions E7, E8)
  registry.registerPath({
    method: 'get',
    path: '/admin/stats',
    tags: ['admin'],
    summary: 'Dashboard cards and charts, Asia/Dhaka days and months; poll every 60 s (ADMIN)',
    security: bearer,
    responses: { 200: ok('The numbers', adminStatsSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/audit-logs',
    tags: ['admin'],
    summary: 'Audit trail, newest first, before/after redacted; read only (ADMIN)',
    security: bearer,
    request: { query: adminListAuditLogsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(auditLogSchema)) },
      ...errors(400, 401, 403),
    },
  });

  // SMS page: gateway settings, balance, log (decision 0009)
  registry.registerPath({
    method: 'get',
    path: '/admin/sms/settings',
    tags: ['admin'],
    summary: 'SMS gateway settings; the API key is never returned, only its last 4 (ADMIN)',
    security: bearer,
    responses: { 200: ok('The settings in use', smsSettingsSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'put',
    path: '/admin/sms/settings',
    tags: ['admin'],
    summary: 'Save the gateway; a left-out apiKey keeps the stored one, audit logged (ADMIN)',
    security: bearer,
    request: { body: { content: json(updateSmsSettingsBodySchema) } },
    responses: { 200: ok('The new settings', smsSettingsSchema), ...errors(400, 401, 403) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/sms/settings/api-key',
    tags: ['admin'],
    summary: 'The full stored API key, no-store, audit logged without the key (ADMIN)',
    security: bearer,
    responses: { 200: ok('The key, null when none', smsApiKeyResponseSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/sms/settings/check',
    tags: ['admin'],
    summary: 'Check a typed (or the stored) API key by reading the balance (ADMIN)',
    security: bearer,
    request: { body: { content: json(checkSmsSettingsBodySchema) } },
    responses: {
      200: ok('Whether the gateway took the key', smsCheckResultSchema),
      ...errors(400, 401, 403, 409),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/sms/summary',
    tags: ['admin'],
    summary: 'Balance from the gateway and SMS counts, Asia/Dhaka days (ADMIN)',
    security: bearer,
    responses: { 200: ok('The summary', smsSummarySchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/sms/logs',
    tags: ['admin'],
    summary: 'Every SMS, newest first; the text is never stored (ADMIN)',
    security: bearer,
    request: { query: adminListSmsLogsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(smsLogSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/sms/test',
    tags: ['admin'],
    summary: 'Send a test SMS, at most 10 an hour, audit logged (ADMIN)',
    security: bearer,
    request: { body: { content: json(sendTestSmsBodySchema) } },
    responses: {
      201: ok('The log row', smsLogSchema.nullable()),
      ...errors(400, 401, 403, 409, 429),
    },
  });

  // Sign-up guard and support contact
  registry.registerPath({
    method: 'get',
    path: '/support-contact',
    tags: ['auth'],
    summary: 'How to reach the office: phone, WhatsApp, email, address, hours (public)',
    responses: { 200: ok('The contact details; null fields are not set', supportContactSchema) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/settings/access',
    tags: ['admin'],
    summary: 'Support number and sign-up limits (ADMIN)',
    security: bearer,
    responses: { 200: ok('The settings in use', accessSettingsSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'put',
    path: '/admin/settings/access',
    tags: ['admin'],
    summary: 'Save the support number and sign-up limits, audit logged (ADMIN)',
    security: bearer,
    request: { body: { content: json(accessSettingsSchema) } },
    responses: { 200: ok('The new settings', accessSettingsSchema), ...errors(400, 401, 403) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/settings/contact',
    tags: ['admin'],
    summary: 'Contact details shown on the contact page and in the apps (ADMIN)',
    security: bearer,
    responses: { 200: ok('The contact details', contactSettingsSchema), ...errors(401, 403) },
  });
  registry.registerPath({
    method: 'put',
    path: '/admin/settings/contact',
    tags: ['admin'],
    summary: 'Save the contact details, audit logged (ADMIN)',
    security: bearer,
    request: { body: { content: json(contactSettingsSchema) } },
    responses: {
      200: ok('The new contact details', contactSettingsSchema),
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/access-blocks',
    tags: ['admin'],
    summary: 'Blocked and allowed phones, devices and IPs, newest first (ADMIN)',
    security: bearer,
    request: { query: adminListAccessBlocksQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(accessBlockSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/access-blocks',
    tags: ['admin'],
    summary: 'Block or allow a phone, device or IP; replaces the same value, audit logged (ADMIN)',
    security: bearer,
    request: { body: { content: json(createAccessBlockBodySchema) } },
    responses: { 201: ok('The saved row', accessBlockSchema), ...errors(400, 401, 403) },
  });
  registry.registerPath({
    method: 'delete',
    path: '/admin/access-blocks/{id}',
    tags: ['admin'],
    summary: 'Lift a block or an allow, audit logged (ADMIN)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 204: { description: 'Removed' }, ...errors(400, 401, 403, 404) },
  });

  // Mistri Shop: products and settings (Phase S, decision 0006)
  registry.registerPath({
    method: 'get',
    path: '/products',
    tags: ['shop'],
    summary: 'Active products, by sortOrder then name; no login',
    request: { query: listProductsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(productSchema)) },
      ...errors(400),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/products/{id}',
    tags: ['shop'],
    summary: 'One active product; no login',
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The product', productSchema), ...errors(400, 404) },
  });
  registry.registerPath({
    method: 'get',
    path: '/shop/settings',
    tags: ['shop'],
    summary: 'The home delivery fee the cart shows; no login',
    responses: { 200: ok('The settings', shopSettingsSchema) },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/products',
    tags: ['admin'],
    summary: 'Every product, active or not (ADMIN)',
    security: bearer,
    request: { query: adminListProductsQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(adminProductSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/admin/products',
    tags: ['admin'],
    summary: 'Add a product; imageKeys are your PRODUCT uploads (ADMIN, audit logged)',
    security: bearer,
    request: { body: { content: json(createProductBodySchema) } },
    responses: { 201: ok('The product', adminProductSchema), ...errors(400, 401, 403, 503) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/products/{id}',
    tags: ['admin'],
    summary: 'Change a product; imageKeys and skillIds replace the list (ADMIN, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(updateProductBodySchema) },
    },
    responses: { 200: ok('The product', adminProductSchema), ...errors(400, 401, 403, 404, 503) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/shop/settings',
    tags: ['admin'],
    summary: 'Set the home delivery fee (ADMIN, audit logged)',
    security: bearer,
    request: { body: { content: json(updateShopSettingsBodySchema) } },
    responses: { 200: ok('The settings', shopSettingsSchema), ...errors(400, 401, 403) },
  });

  // Mistri Shop: the buyer's orders (Phase S, decision 0006)
  registry.registerPath({
    method: 'post',
    path: '/orders',
    tags: ['shop'],
    summary:
      'Place an order; prices from the database, 409 ORDER_PRICE_CHANGED if expectedTotal differs (CUSTOMER, WORKER)',
    security: bearer,
    request: { body: { content: json(createOrderBodySchema) } },
    responses: { 201: ok('The order', orderDetailSchema), ...errors(400, 401, 403, 409, 503) },
  });
  registry.registerPath({
    method: 'get',
    path: '/orders',
    tags: ['shop'],
    summary: 'My orders, newest first (CUSTOMER, WORKER)',
    security: bearer,
    request: { query: listOrdersQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(orderSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/orders/{id}',
    tags: ['shop'],
    summary: 'One of my orders with its history (CUSTOMER, WORKER)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The order', orderDetailSchema), ...errors(400, 401, 403, 404) },
  });
  registry.registerPath({
    method: 'post',
    path: '/orders/{id}/cancel',
    tags: ['shop'],
    summary: 'Cancel my order while it is PLACED (CUSTOMER, WORKER)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(cancelOrderBodySchema) },
    },
    responses: { 200: ok('The order', orderDetailSchema), ...errors(400, 401, 403, 404, 409) },
  });
  registry.registerPath({
    method: 'post',
    path: '/orders/{id}/payment',
    tags: ['shop'],
    summary: 'Send a new TrxID after the admin rejected the payment (CUSTOMER, WORKER)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(resubmitOrderPaymentBodySchema) },
    },
    responses: { 200: ok('The order', orderDetailSchema), ...errors(400, 401, 403, 404, 409, 503) },
  });

  // Mistri Shop: admin order handling (Phase S, decision 0006)
  registry.registerPath({
    method: 'get',
    path: '/admin/orders',
    tags: ['admin'],
    summary: 'Every order, newest first; q = order number or start of a TrxID (ADMIN)',
    security: bearer,
    request: { query: adminListOrdersQuerySchema },
    responses: {
      200: { description: 'One page', content: json(paginatedResponse(adminOrderSchema)) },
      ...errors(400, 401, 403),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/admin/orders/{id}',
    tags: ['admin'],
    summary: 'One order with buyer, payment proof link and history (ADMIN)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: { 200: ok('The order', adminOrderDetailSchema), ...errors(400, 401, 403, 404) },
  });
  registry.registerPath({
    method: 'patch',
    path: '/admin/orders/{id}',
    tags: ['admin'],
    summary:
      'Correct the phone, place or note while open, quantities while PLACED and cash (ADMIN, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(adminUpdateOrderBodySchema) },
    },
    responses: {
      200: ok('The order', adminOrderDetailSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });
  for (const action of ORDER_ACTIONS) {
    registry.registerPath({
      method: 'post',
      path: `/admin/orders/{id}/${ORDER_ACTION_ROUTES[action]}`,
      tags: ['admin'],
      summary:
        action === 'CONFIRM'
          ? 'Confirm: needs a verified payment or cash, takes the stock (ADMIN, audit logged)'
          : action === 'CANCEL'
            ? 'Cancel; gives the stock back if it was taken (ADMIN, audit logged)'
            : `${action} (ADMIN, audit logged)`,
      security: bearer,
      request: {
        params: z.object({ id: idSchema }),
        body: {
          content: json(action === 'CANCEL' ? cancelOrderBodySchema : orderNoteBodySchema),
        },
      },
      responses: {
        200: ok('The order', adminOrderDetailSchema),
        ...errors(400, 401, 403, 404, 409),
      },
    });
  }
  registry.registerPath({
    method: 'post',
    path: '/admin/orders/{id}/payment',
    tags: ['admin'],
    summary: 'Verify or reject a wallet payment, once, while PLACED (ADMIN, audit logged)',
    security: bearer,
    request: {
      params: z.object({ id: idSchema }),
      body: { content: json(reviewOrderPaymentBodySchema) },
    },
    responses: {
      200: ok('The order', adminOrderDetailSchema),
      ...errors(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/admin/reports/{type}',
    tags: ['admin'],
    summary: `Download a report as xlsx (Bangla headers, Asia/Dhaka days); over ${REPORT_MAX_ROWS} rows → 400 REPORT_TOO_LARGE (ADMIN)`,
    security: bearer,
    request: { params: reportParamsSchema, query: reportQuerySchema },
    responses: {
      200: {
        description: 'The file, as an attachment',
        content: {
          [REPORT_CONTENT_TYPES.xlsx]: { schema: { type: 'string', format: 'binary' } },
        },
      },
      ...errors(400, 401, 403),
    },
  });

  return generateOpenApiDocument(registry);
}
