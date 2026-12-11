/**
 * Fake API for development without apps/api (EXPO_PUBLIC_API_MOCKING=enabled), used as an axios
 * adapter: MSW does not run in React Native without packages we chose not to add (K2).
 * Every answer is parsed with the @mistri/shared schema first, so it cannot drift from the contract.
 * Data lives in memory and resets when the app reloads.
 *
 * Fake users (password MOCK_PASSWORD). They only exist here; nothing ever calls or texts them.
 *   01300000101 customer · 01300000103 customer who must change the password
 *   01300000102 approved worker · 01300000104 worker waiting for approval
 *   01300000105 approved worker with overdue commission
 *   01300000106 approved worker whose dashboard always fails (to see the error state)
 */
import {
  areaSchema,
  areaWithDescendants,
  authTokensResponseSchema,
  changePasswordBodySchema,
  dataResponse,
  errorResponseSchema,
  listWorkersQuerySchema,
  paginatedResponse,
  skillSchema,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
  loginBodySchema,
  meResponseSchema,
  myWorkerProfileSchema,
  registerBodySchema,
  updateAvailabilityBodySchema,
  workerDashboardSchema,
  type ApiErrorCode,
  type AuthUser,
  type MyWorkerProfile,
  type WorkerDashboard,
} from '@mistri/shared';
import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { z } from 'zod';

import { MOCK_AREAS, MOCK_SKILLS, MOCK_WORKERS, mockReviews } from './catalog-data';

export const MOCK_PASSWORD = 'mock-password';
const DELAY_MS = 400;
const createdAt = '2026-12-01T04:00:00.000Z';

interface MockAccount {
  user: AuthUser;
  password: string;
  worker?: MyWorkerProfile;
  dashboard?: WorkerDashboard;
}

const electrician = {
  id: 1,
  slug: 'electrician',
  nameBn: 'ইলেকট্রিশিয়ান',
  nameEn: 'Electrician',
  icon: 'zap',
};
const fulbaria = {
  id: 1,
  nameBn: 'ফুলবাড়িয়া পৌরসভা',
  nameEn: 'Fulbaria',
  type: 'MUNICIPALITY' as const,
  parentId: null,
};

function user(n: number, role: AuthUser['role'], name: string, must = false): AuthUser {
  return {
    id: `0193b3c4-0000-7000-8000-000000000${n}`,
    phone: `+8801300000${n}`,
    name,
    role,
    status: 'ACTIVE',
    avatarUrl: null,
    mustChangePassword: must,
    createdAt,
  };
}

function worker(
  account: AuthUser,
  status: MyWorkerProfile['status'],
  code: string | null,
): MyWorkerProfile {
  const approved = status === 'APPROVED';
  return {
    id: `0193b3c4-0000-7000-8000-000000001${account.phone.slice(-3)}`,
    workerCode: code,
    name: account.name ?? '',
    avatarUrl: null,
    skills: [electrician],
    areas: [fulbaria],
    availability: approved ? 'ONLINE' : 'OFFLINE',
    avgRating: approved ? 4.8 : 0,
    ratingCount: approved ? 37 : 0,
    totalJobs: approved ? 120 : 0,
    experienceYears: 8,
    dailyRate: 120_000,
    bio: null,
    training: null,
    contractNote: null,
    portfolio: [],
    approvedAt: approved ? createdAt : null,
    status,
    rejectionReason: null,
    createdAt,
  };
}

function seed(): MockAccount[] {
  const karim = user(102, 'WORKER', 'মোঃ আব্দুল করিম');
  const pending = user(104, 'WORKER', 'নতুন মিস্ত্রী');
  const overdue = user(105, 'WORKER', 'রফিক মিয়া');
  const broken = user(106, 'WORKER', 'সার্ভার সমস্যা');
  return [
    { user: user(101, 'CUSTOMER', 'নকল গ্রাহক'), password: MOCK_PASSWORD },
    { user: user(103, 'CUSTOMER', 'নতুন পাসওয়ার্ড দরকার', true), password: MOCK_PASSWORD },
    {
      user: karim,
      password: MOCK_PASSWORD,
      worker: worker(karim, 'APPROVED', 'M247-001'),
      dashboard: {
        newBookings: 5,
        activeBookings: 2,
        completedJobs: 120,
        thisMonthEarnings: 6_000_000,
        commission: { dueTotal: 600_000, dueCount: 6, overdue: false },
        rating: { avgRating: 4.8, ratingCount: 37 },
        availability: 'ONLINE',
      },
    },
    {
      user: pending,
      password: MOCK_PASSWORD,
      worker: worker(pending, 'PENDING_VERIFICATION', null),
    },
    {
      user: overdue,
      password: MOCK_PASSWORD,
      worker: { ...worker(overdue, 'APPROVED', 'M247-002'), availability: 'OFFLINE' },
      dashboard: {
        newBookings: 0,
        activeBookings: 0,
        completedJobs: 14,
        thisMonthEarnings: 0,
        commission: { dueTotal: 250_000, dueCount: 3, overdue: true },
        rating: { avgRating: 4.2, ratingCount: 9 },
        availability: 'OFFLINE',
      },
    },
    { user: broken, password: MOCK_PASSWORD, worker: worker(broken, 'APPROVED', 'M247-003') },
  ];
}

const db = { accounts: seed(), tokens: new Map<string, MockAccount>(), issued: 0 };

export function resetMockApi(): void {
  db.accounts = seed();
  db.tokens.clear();
}

// ── Helpers ─────────────────────────────────────────────────────────────

interface MockResult {
  status: number;
  body?: unknown;
}

const ok = <S extends z.ZodType>(schema: S, body: z.input<S>, status = 200): MockResult => ({
  status,
  body: schema.parse(body),
});

const fail = (status: number, code: ApiErrorCode, message: string): MockResult =>
  ok(errorResponseSchema, { error: { code, message } }, status);

const UNAUTHENTICATED = () => fail(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');

function issueTokens(account: MockAccount, status = 200): MockResult {
  db.issued += 1;
  const accessToken = `mock-access-${db.issued}`;
  const refreshToken = `mock-refresh-${db.issued}`;
  db.tokens.set(accessToken, account);
  db.tokens.set(refreshToken, account);
  return ok(
    dataResponse(authTokensResponseSchema),
    {
      data: {
        accessToken,
        accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        refreshToken,
        user: account.user,
      },
    },
    status,
  );
}

function parseBody(config: InternalAxiosRequestConfig): unknown {
  if (typeof config.data !== 'string') return config.data ?? {};
  try {
    return JSON.parse(config.data);
  } catch {
    return {};
  }
}

function validationError(issues: z.core.$ZodIssue[]): MockResult {
  return ok(
    errorResponseSchema,
    {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'তথ্যে ভুল আছে',
        details: issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    },
    400,
  );
}

// ── Public catalog and worker search ────────────────────────────────────

const WORKER_PATH = /^\/workers\/([0-9a-f-]{36})(\/reviews)?$/;

/** Offset-based cursors are enough for fake data; the real api's cursor is opaque too. */
function page<T>(items: readonly T[], query: { cursor?: string; limit: number }) {
  const start = query.cursor ? Number(query.cursor) : 0;
  const slice = items.slice(start, start + query.limit);
  const next = start + query.limit < items.length ? String(start + query.limit) : null;
  return { data: slice, meta: { nextCursor: next } };
}

function publicRoute(
  method: string,
  path: string,
  query: Record<string, unknown>,
): MockResult | null {
  if (method !== 'GET') return null;
  if (path === '/skills') return ok(dataResponse(z.array(skillSchema)), { data: MOCK_SKILLS });
  if (path === '/areas') return ok(dataResponse(z.array(areaSchema)), { data: MOCK_AREAS });

  if (path === '/workers') {
    const parsed = listWorkersQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const q = parsed.data;
    const areaIds = q.area === undefined ? null : areaWithDescendants(MOCK_AREAS, q.area);
    const sortKey = {
      rating: 'avgRating',
      jobs: 'totalJobs',
      experience: 'experienceYears',
    } as const;
    const list = MOCK_WORKERS.filter(
      (w) =>
        (q.skill === undefined || w.skills.some((s) => s.id === q.skill)) &&
        (areaIds === null || w.areas.some((a) => areaIds.includes(a.id))) &&
        (q.online === undefined || (w.availability === 'ONLINE') === q.online),
    ).sort((a, b) => b[sortKey[q.sort]] - a[sortKey[q.sort]]);
    const cards = list.map((w) => workerCardSchema.parse(w));
    return ok(paginatedResponse(workerCardSchema), page(cards, q));
  }

  const match = WORKER_PATH.exec(path);
  if (!match) return null;
  const worker = MOCK_WORKERS.find((w) => w.id === match[1]);
  if (!worker) return fail(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');
  if (!match[2]) return ok(dataResponse(workerProfileSchema), { data: worker });

  const reviews = mockReviews(worker);
  const limit = Math.min(Number(query.limit ?? 20) || 20, 100);
  const { data, meta } = page(reviews, { cursor: query.cursor as string | undefined, limit });
  const share = (part: number) => Math.round(worker.ratingCount * part);
  const four = share(0.2);
  const three = share(0.05);
  return ok(workerReviewsResponseSchema, {
    data,
    meta: {
      ...meta,
      avgRating: worker.avgRating,
      ratingCount: worker.ratingCount,
      breakdown: { '5': worker.ratingCount - four - three, '4': four, '3': three, '2': 0, '1': 0 },
    },
  });
}

// ── Routes ──────────────────────────────────────────────────────────────

function route(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  account?: MockAccount,
): MockResult {
  const key = `${method} ${path}`;
  if (!path.startsWith('/workers/me')) {
    const open = publicRoute(method, path, query);
    if (open) return open;
  }

  switch (key) {
    case 'POST /auth/login': {
      const parsed = loginBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      const match = db.accounts.find(
        (a) => a.user.phone === parsed.data.phone && a.password === parsed.data.password,
      );
      return match
        ? issueTokens(match)
        : fail(401, 'INVALID_CREDENTIALS', 'ফোন নম্বর বা পাসওয়ার্ড ভুল');
    }
    case 'POST /auth/register': {
      const parsed = registerBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      if (db.accounts.some((a) => a.user.phone === parsed.data.phone)) {
        return fail(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট খোলা হয়েছে');
      }
      const created: MockAccount = {
        password: parsed.data.password,
        user: {
          ...user(199, 'CUSTOMER', parsed.data.name),
          id: `0193b3c4-0000-7000-8000-${String(Date.now()).slice(-12)}`,
          phone: parsed.data.phone,
          createdAt: new Date().toISOString(),
        },
      };
      db.accounts.push(created);
      return issueTokens(created, 201);
    }
    case 'POST /auth/refresh': {
      const token = (body as { refreshToken?: string }).refreshToken;
      const owner = token ? db.tokens.get(token) : undefined;
      return owner ? issueTokens(owner) : UNAUTHENTICATED();
    }
    case 'POST /auth/logout': {
      const token = (body as { refreshToken?: string }).refreshToken;
      if (token) db.tokens.delete(token);
      return { status: 204 };
    }
  }

  if (!account) return UNAUTHENTICATED();

  switch (key) {
    case 'GET /me':
      return ok(dataResponse(meResponseSchema), { data: account.user });
    case 'POST /me/password': {
      const parsed = changePasswordBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      if (parsed.data.currentPassword !== account.password) {
        return fail(401, 'INVALID_CREDENTIALS', 'বর্তমান পাসওয়ার্ড ভুল');
      }
      account.password = parsed.data.newPassword;
      account.user = { ...account.user, mustChangePassword: false };
      return issueTokens(account);
    }
  }

  if (path.startsWith('/workers/me')) {
    if (!account.worker) return fail(403, 'FORBIDDEN', 'শুধু মিস্ত্রীদের জন্য');
    const approved = account.worker.status === 'APPROVED';
    switch (key) {
      case 'GET /workers/me':
        return ok(dataResponse(myWorkerProfileSchema), { data: account.worker });
      case 'GET /workers/me/dashboard':
        if (approved && !account.dashboard) {
          return fail(500, 'INTERNAL_ERROR', 'সার্ভারে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
        }
        if (!approved || !account.dashboard) {
          return fail(403, 'WORKER_NOT_APPROVED', 'আপনার মিস্ত্রী অ্যাকাউন্ট এখনো অনুমোদিত হয়নি');
        }
        return ok(dataResponse(workerDashboardSchema), { data: account.dashboard });
      case 'PATCH /workers/me/availability': {
        if (!approved) {
          return fail(403, 'WORKER_NOT_APPROVED', 'আপনার মিস্ত্রী অ্যাকাউন্ট এখনো অনুমোদিত হয়নি');
        }
        const parsed = updateAvailabilityBodySchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error.issues);
        account.worker = { ...account.worker, availability: parsed.data.availability };
        if (account.dashboard) {
          account.dashboard = { ...account.dashboard, availability: parsed.data.availability };
        }
        return ok(dataResponse(myWorkerProfileSchema), { data: account.worker });
      }
    }
  }

  return fail(404, 'NOT_FOUND', 'পাওয়া যায়নি');
}

/** Answers every request from the fake data above, like the real API would. */
export const mockAdapter: AxiosAdapter = async (config) => {
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

  const url = new URL(config.url ?? '/', 'http://mock.local');
  const basePath = new URL(config.baseURL ?? 'http://mock.local', 'http://mock.local').pathname;
  const path = url.pathname.startsWith(basePath)
    ? url.pathname.slice(basePath.replace(/\/$/, '').length) || '/'
    : url.pathname;
  const auth = AxiosHeaders.from(config.headers).get('Authorization');
  const token = typeof auth === 'string' ? auth.replace(/^Bearer /, '') : undefined;
  const account = token ? db.tokens.get(token) : undefined;

  const query: Record<string, unknown> = {
    ...Object.fromEntries(url.searchParams),
    ...(config.params as Record<string, unknown> | undefined),
  };
  // Query values arrive as strings over HTTP; keep the fake API honest about that.
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) delete query[key];
    else query[key] = String(value);
  }
  const result = route(
    (config.method ?? 'get').toUpperCase(),
    path,
    parseBody(config),
    query,
    account,
  );
  const response: AxiosResponse = {
    data: result.body ?? '',
    status: result.status,
    statusText: '',
    headers: new AxiosHeaders({ 'content-type': 'application/json' }),
    config,
    request: {},
  };
  if (result.status >= 400) {
    throw new AxiosError(
      `Request failed with status code ${result.status}`,
      result.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      {},
      response,
    );
  }
  return response;
};
