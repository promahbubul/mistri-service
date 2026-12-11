import {
  adminAreaSchema,
  adminResetPasswordResponseSchema,
  adminSkillSchema,
  areaSchema,
  catalogIdSchema,
  createAreaBodySchema,
  createSkillBodySchema,
  authTokensResponseSchema,
  changePasswordBodySchema,
  dataResponse,
  errorResponseSchema,
  idSchema,
  loginBodySchema,
  logoutBodySchema,
  meResponseSchema,
  refreshBodySchema,
  registerBodySchema,
  signUploadBodySchema,
  signUploadResponseSchema,
  skillSchema,
  updateAreaBodySchema,
  updateMeBodySchema,
  updateSkillBodySchema,
} from '@mistri/shared';
import {
  createApiRegistry,
  generateOpenApiDocument,
  type OpenApiDocument,
} from '@mistri/shared/openapi';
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

  // Admin
  registry.registerPath({
    method: 'post',
    path: '/admin/users/{id}/reset-password',
    tags: ['admin'],
    summary: 'Forgotten password: a temporary password, shown once (ADMIN)',
    security: bearer,
    request: { params: z.object({ id: idSchema }) },
    responses: {
      200: ok('The temporary password', adminResetPasswordResponseSchema),
      ...errors(400, 401, 403, 404),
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

  return generateOpenApiDocument(registry);
}
