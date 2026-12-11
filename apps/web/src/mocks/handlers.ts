/**
 * Fake API for development and tests, built from the @mistri/shared contract (MSW).
 * It answers like the web BFF (src/server/bff.ts), not like the raw API: session routes return the
 * user without tokens and set the `mistri_session` cookie that proxy.ts reads.
 * Every response is parsed with the shared schema before it is sent, so a mock can never drift
 * from what the real API promises. Data is in memory and resets on reload.
 *
 * Fake users. They must pass bdPhoneSchema (013–019), so they look like real numbers: they live only
 * in this mock, and nothing ever calls or texts them.
 *   admin +8801300000100, customer +8801300000101, worker +8801300000102,
 *   customer who must change the password +8801300000103; password MOCK_PASSWORD
 */
import {
  areaSchema,
  areaWithDescendants,
  changePasswordBodySchema,
  dataResponse,
  errorResponseSchema,
  listWorkersQuerySchema,
  loginBodySchema,
  meResponseSchema,
  paginatedResponse,
  registerBodySchema,
  skillSchema,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
  type ApiErrorCode,
  type AuthUser,
} from '@mistri/shared';
import { HttpResponse, http } from 'msw/http';
import { z } from 'zod';

import { webSessionResponseSchema } from '@/features/auth/schemas';
import { SESSION_COOKIE } from '@/server/session-cookies';

import { MOCK_AREAS, MOCK_SKILLS, MOCK_WORKERS, mockReviews } from './catalog-data';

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
        id: '0193b3c4-0000-7000-8000-000000000100',
        phone: '+8801300000100',
        name: 'নকল অ্যাডমিন',
        role: 'ADMIN',
        status: 'ACTIVE',
        avatarUrl: null,
        mustChangePassword: false,
        createdAt,
      },
    },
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
    {
      password: MOCK_PASSWORD,
      user: {
        id: '0193b3c4-0000-7000-8000-000000000103',
        phone: '+8801300000103',
        name: 'নতুন পাসওয়ার্ড দরকার',
        role: 'CUSTOMER',
        status: 'ACTIVE',
        avatarUrl: null,
        mustChangePassword: true,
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
  headers?: HeadersInit,
) {
  return HttpResponse.json(schema.parse(body), { status, headers });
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

/** A signed-in response, as the BFF sends it: no tokens, and the role cookie for proxy.ts. */
function session(user: AuthUser) {
  // MSW copies Set-Cookie to document.cookie only when it is given here, at creation.
  return json(
    webSessionResponseSchema,
    {
      data: {
        accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_MS).toISOString(),
        user,
      },
    },
    200,
    { 'Set-Cookie': `${SESSION_COOKIE}=${user.role}; Path=/; SameSite=Lax` },
  );
}

/** Offset cursors are enough for fake data; the real api's cursor is opaque too. */
function page<T>(items: readonly T[], cursor: string | undefined, limit: number) {
  const start = cursor ? Number(cursor) : 0;
  const next = start + limit < items.length ? String(start + limit) : null;
  return { data: items.slice(start, start + limit), meta: { nextCursor: next } };
}

const SORT_FIELD = {
  rating: 'avgRating',
  jobs: 'totalJobs',
  experience: 'experienceYears',
} as const;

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
      return session(match.user);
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
      return session(user);
    }),

    http.post(url('/auth/refresh'), () => {
      const user = signedInUser();
      if (!user) return error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
      return session(user);
    }),

    http.post(url('/auth/logout'), () => {
      db.signedInUserId = null;
      return new HttpResponse(null, {
        status: 204,
        headers: { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0` },
      });
    }),

    http.post(url('/me/password'), async ({ request }) => {
      const current = db.users.find((u) => u.user.id === db.signedInUserId);
      if (!current) return error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
      const body = changePasswordBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      if (body.data.currentPassword !== current.password) {
        return error(401, 'INVALID_CREDENTIALS', 'বর্তমান পাসওয়ার্ড ভুল');
      }
      current.password = body.data.newPassword;
      current.user = { ...current.user, mustChangePassword: false };
      return session(current.user);
    }),

    // ── Public catalog and worker search ──
    http.get(url('/skills'), () => json(dataResponse(z.array(skillSchema)), { data: MOCK_SKILLS })),
    http.get(url('/areas'), () => json(dataResponse(z.array(areaSchema)), { data: MOCK_AREAS })),

    http.get(url('/workers'), ({ request }) => {
      const query = listWorkersQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!query.success) return validationError(query.error.issues);
      const q = query.data;
      const areaIds = q.area === undefined ? null : areaWithDescendants(MOCK_AREAS, q.area);
      const cards = MOCK_WORKERS.filter(
        (w) =>
          (q.skill === undefined || w.skills.some((s) => s.id === q.skill)) &&
          (areaIds === null || w.areas.some((a) => areaIds.includes(a.id))) &&
          (q.online === undefined || (w.availability === 'ONLINE') === q.online),
      )
        .sort((a, b) => b[SORT_FIELD[q.sort]] - a[SORT_FIELD[q.sort]])
        .map((w) => workerCardSchema.parse(w));
      return json(paginatedResponse(workerCardSchema), page(cards, q.cursor, q.limit));
    }),

    http.get(url('/workers/:id'), ({ params }) => {
      const worker = MOCK_WORKERS.find((w) => w.id === params.id);
      if (!worker) return error(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');
      return json(dataResponse(workerProfileSchema), { data: worker });
    }),

    http.get(url('/workers/:id/reviews'), ({ params, request }) => {
      const worker = MOCK_WORKERS.find((w) => w.id === params.id);
      if (!worker) return error(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');
      const search = new URL(request.url).searchParams;
      const limit = Math.min(Number(search.get('limit') ?? 20) || 20, 100);
      const { data, meta } = page(mockReviews(worker), search.get('cursor') ?? undefined, limit);
      const four = Math.round(worker.ratingCount * 0.2);
      const three = Math.round(worker.ratingCount * 0.05);
      return json(workerReviewsResponseSchema, {
        data,
        meta: {
          ...meta,
          avgRating: worker.avgRating,
          ratingCount: worker.ratingCount,
          breakdown: {
            '5': worker.ratingCount - four - three,
            '4': four,
            '3': three,
            '2': 0,
            '1': 0,
          },
        },
      });
    }),

    http.get(url('/me'), () => {
      const user = signedInUser();
      if (!user) return error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
      return json(dataResponse(meResponseSchema), { data: user });
    }),
  ];
}
