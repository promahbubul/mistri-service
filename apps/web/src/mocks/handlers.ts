/**
 * Fake API for development and tests, built from the @mistri/shared contract (MSW).
 * Every response is parsed with the shared schema before it is sent, so a mock can never drift
 * from what the real API promises. Data is in memory and resets on reload.
 *
 * Fake users. They must pass bdPhoneSchema (013–019), so they look like real numbers: they live only
 * in this mock, and nothing ever calls or texts them.
 *   customer +8801300000101, worker +8801300000102, password MOCK_PASSWORD
 */
import {
  authTokensResponseSchema,
  dataResponse,
  errorResponseSchema,
  loginBodySchema,
  meResponseSchema,
  registerBodySchema,
  type ApiErrorCode,
  type AuthUser,
} from '@mistri/shared';
import { HttpResponse, http } from 'msw/http';
import type { z } from 'zod';

export const MOCK_PASSWORD = 'mock-password';
const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;

interface MockUser {
  user: AuthUser;
  password: string;
}

function seedUsers(): MockUser[] {
  const createdAt = '2026-12-01T04:00:00.000Z';
  return [
    {
      password: MOCK_PASSWORD,
      user: {
        id: '0193b3c4-0000-7000-8000-000000000101',
        phone: '+8801300000101',
        name: 'নকল গ্রাহক',
        role: 'CUSTOMER',
        status: 'ACTIVE',
        avatarUrl: null,
        mustChangePassword: false,
        createdAt,
      },
    },
    {
      password: MOCK_PASSWORD,
      user: {
        id: '0193b3c4-0000-7000-8000-000000000102',
        phone: '+8801300000102',
        name: 'নকল মিস্ত্রী',
        role: 'WORKER',
        status: 'ACTIVE',
        avatarUrl: null,
        mustChangePassword: false,
        createdAt,
      },
    },
  ];
}

/** In-memory state behind the handlers. Tests call `resetMockDb()` between cases. */
const db: { users: MockUser[]; signedInUserId: string | null } = {
  users: seedUsers(),
  signedInUserId: null,
};

export function resetMockDb(): void {
  db.users = seedUsers();
  db.signedInUserId = null;
}

// ── Helpers ─────────────────────────────────────────────────────────────

function json<S extends z.ZodType<Record<string, unknown>>>(
  schema: S,
  body: z.input<S>,
  status = 200,
) {
  return HttpResponse.json(schema.parse(body), { status });
}

function error(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: { path: string; message: string }[],
) {
  return json(errorResponseSchema, { error: { code, message, details } }, status);
}

function validationError(issues: z.core.$ZodIssue[]) {
  return error(
    400,
    'VALIDATION_ERROR',
    'তথ্যে ভুল আছে',
    issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
  );
}

function tokens(user: AuthUser) {
  return json(dataResponse(authTokensResponseSchema), {
    data: {
      accessToken: `mock-access-${user.id}`,
      accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_MS).toISOString(),
      user,
    },
  });
}

const signedInUser = () => db.users.find((u) => u.user.id === db.signedInUserId)?.user;

// ── Handlers ────────────────────────────────────────────────────────────

/** `baseUrl` is the absolute API base, e.g. http://localhost:3000/api/v1. */
export function createHandlers(baseUrl: string) {
  const url = (path: string) => `${baseUrl.replace(/\/$/, '')}${path}`;

  return [
    http.post(url('/auth/login'), async ({ request }) => {
      const body = loginBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      const match = db.users.find(
        (u) => u.user.phone === body.data.phone && u.password === body.data.password,
      );
      // Same message for an unknown phone and a wrong password (decision 0002).
      if (!match) return error(401, 'INVALID_CREDENTIALS', 'ফোন নম্বর বা পাসওয়ার্ড ভুল');
      db.signedInUserId = match.user.id;
      return tokens(match.user);
    }),

    http.post(url('/auth/register'), async ({ request }) => {
      const body = registerBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      if (db.users.some((u) => u.user.phone === body.data.phone)) {
        return error(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট খোলা হয়েছে');
      }
      const user: AuthUser = {
        id: crypto.randomUUID(),
        phone: body.data.phone,
        name: body.data.name,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        avatarUrl: null,
        mustChangePassword: false,
        createdAt: new Date().toISOString(),
      };
      db.users.push({ user, password: body.data.password });
      db.signedInUserId = user.id;
      return tokens(user);
    }),

    http.post(url('/auth/refresh'), () => {
      const user = signedInUser();
      if (!user) return error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
      return tokens(user);
    }),

    http.post(url('/auth/logout'), () => {
      db.signedInUserId = null;
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(url('/me'), () => {
      const user = signedInUser();
      if (!user) return error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
      return json(dataResponse(meResponseSchema), { data: user });
    }),
  ];
}
