/**
 * Fake API for development without apps/api (EXPO_PUBLIC_API_MOCKING=enabled), used as an axios
 * adapter: MSW does not run in React Native without packages we chose not to add (K2).
 * Every answer is parsed with the src/contracts schema first, so it cannot drift from the contract.
 * Data lives in memory and resets when the app reloads.
 *
 * Fake users (password MOCK_PASSWORD). They only exist here; nothing ever calls or texts them.
 *   01300000101 customer · 01300000103 customer who must change the password
 *   01300000102 approved worker · 01300000104 worker waiting for approval
 *   01300000105 approved worker with overdue commission
 *   01300000106 approved worker whose dashboard always fails (to see the error state)
 *   01300000107 worker whose application was rejected (to try applying again)
 * NID 1234567890 is taken (by the approved worker), to see NID_ALREADY_REGISTERED.
 * Customer 101 has a booking in every status, most with worker 102 (see mock-bookings.ts).
 * Worker 102 has dues, a payment waiting for the admin and a rejected one; 105's dues are overdue
 * (mock-commissions.ts). The dashboard's money and the earnings report come from the same list.
 * Uploads are signed but never sent anywhere: lib/upload skips Cloudinary while mocking.
 */
import {
  applyWorkerBodySchema,
  createPortfolioItemBodySchema,
  PORTFOLIO_MAX_ITEMS,
  updateWorkerProfileBodySchema,
  areaSchema,
  areaWithDescendants,
  buildUploadKey,
  isUploadKeyOwnedBy,
  signUploadBodySchema,
  signUploadResponseSchema,
  authTokensResponseSchema,
  changePasswordBodySchema,
  deleteMeBodySchema,
  dataResponse,
  earningsQuerySchema,
  earningsResponseSchema,
  listWorkersQuerySchema,
  paginatedResponse,
  portfolioItemSchema,
  skillSchema,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
  loginBodySchema,
  meResponseSchema,
  myWorkerProfileSchema,
  errorResponseSchema,
  registerBodySchema,
  resetPasswordBodySchema,
  sendOtpBodySchema,
  updateAvailabilityBodySchema,
  workerDashboardSchema,
  type AuthUser,
  type MyWorkerProfile,
  type WorkerDashboard,
} from '@/contracts';
import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { z } from 'zod';

import { MOCK_AREAS, MOCK_SKILLS, MOCK_WORKERS, mockReviews } from './catalog-data';
import { bookingRoute, seedBookings, type StoredBooking } from './mock-bookings';
import {
  dashboardCommission,
  earningsReport,
  moneyRoute,
  recordCommission,
  seedMoney,
  type MoneyStore,
} from './mock-commissions';
import {
  badUploadKey,
  fail,
  fakeUuid,
  mockUploadUrl,
  ok,
  page,
  validationError,
  type MockResult,
} from './mock-http';
import { productRoute } from './mock-shop';

export { rememberMockUpload } from './mock-http';

export const MOCK_PASSWORD = 'mock-password';
const DELAY_MS = 400;
const createdAt = '2026-12-01T04:00:00.000Z';

interface MockAccount {
  user: AuthUser;
  password: string;
  /** Plain NID number; the real api stores only ciphertext + hash. */
  nid?: string;
  worker?: MyWorkerProfile;
  dashboard?: WorkerDashboard;
}

const electrician = {
  id: 1,
  slug: 'electrician',
  nameBn: 'ইলেকট্রিশিয়ান',
  nameEn: 'Electrician',
  icon: 'zap',
  imageUrl: null,
  group: 'MISTRI' as const,
  isRemote: false,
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
    engineer: null,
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
  const rejected = user(107, 'WORKER', 'বাতিল আবেদন');
  return [
    { user: user(101, 'CUSTOMER', 'নকল গ্রাহক'), password: MOCK_PASSWORD },
    { user: user(103, 'CUSTOMER', 'নতুন পাসওয়ার্ড দরকার', true), password: MOCK_PASSWORD },
    {
      user: karim,
      password: MOCK_PASSWORD,
      nid: '1234567890',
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
    {
      user: rejected,
      password: MOCK_PASSWORD,
      nid: '9876543210',
      worker: {
        ...worker(rejected, 'REJECTED', null),
        training: 'যুব উন্নয়ন অধিদপ্তরের ইলেকট্রিক কোর্স',
        bio: 'বাসা-বাড়ির ওয়্যারিংয়ের কাজ করি।',
        rejectionReason: 'NID-এর ছবি ঝাপসা। পরিষ্কার ছবি দিয়ে আবার আবেদন করুন।',
      },
    },
  ];
}

/** Bookings of the fake customer (101), most of them with the approved worker (102). */
function bookingSeed(accounts: MockAccount[]): StoredBooking[] {
  const person = (n: number) => {
    const found = accounts.find((a) => a.user.phone === `+8801300000${n}`);
    if (!found) throw new Error(`No mock account ${n}`);
    return found;
  };
  const customer = person(101).user;
  const other = person(103).user;
  const karim = person(102);
  return seedBookings(
    { id: customer.id, name: customer.name, phone: customer.phone },
    { id: other.id, name: other.name, phone: other.phone },
    {
      id: karim.worker?.id ?? '',
      workerCode: karim.worker?.workerCode ?? null,
      name: karim.user.name,
      avatarUrl: null,
      phone: karim.user.phone,
    },
  );
}

/** Commissions of worker 102 (one of them for the confirmed seed booking) and 105. */
function moneySeed(accounts: MockAccount[], bookings: StoredBooking[]): MoneyStore {
  const workerOf = (n: number) =>
    accounts.find((a) => a.user.phone === `+8801300000${n}`)?.worker?.id ?? '';
  const karim = accounts.find((a) => a.user.phone === '+8801300000102');
  return seedMoney(
    {
      workerId: workerOf(102),
      phone: karim?.user.phone ?? '',
      confirmedBooking: bookings.find((b) => b.status === 'CONFIRMED'),
    },
    { workerId: workerOf(105) },
  );
}

const accounts = seed();
const bookings = bookingSeed(accounts);
const db = {
  accounts,
  tokens: new Map<string, MockAccount>(),
  issued: 0,
  bookings,
  money: moneySeed(accounts, bookings),
};

export function resetMockApi(): void {
  db.accounts = seed();
  db.tokens.clear();
  db.bookings = bookingSeed(db.accounts);
  db.money = moneySeed(db.accounts, db.bookings);
}

// ── Helpers ─────────────────────────────────────────────────────────────

const UNAUTHENTICATED = () => fail(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
/** The default OTP of decision 0007, as the api's DEFAULT_OTP in .env.example. */
const MOCK_OTP = '123456';
const invalidOtp = () =>
  ok(
    errorResponseSchema,
    {
      error: {
        code: 'INVALID_OTP',
        message: 'OTP ভুল',
        details: [{ path: 'body.otp', message: 'OTP ভুল' }],
      },
    },
    400,
  );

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

// ── Public catalog and worker search ────────────────────────────────────

const WORKER_PATH = /^\/workers\/([0-9a-f-]{36})(\/reviews)?$/;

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
        (q.group === undefined || w.skills.some((s) => s.group === q.group)) &&
        (areaIds === null || w.areas.some((a) => areaIds.includes(a.id))) &&
        (q.online === undefined || (w.availability === 'ONLINE') === q.online),
    ).sort((a, b) => b[sortKey[q.sort]] - a[sortKey[q.sort]]);
    const cards = list.map((w) => workerCardSchema.parse(w));
    return ok(paginatedResponse(workerCardSchema), page(cards, q));
  }

  const products = productRoute(path, query);
  if (products) return products;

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

// ── Uploads and applying as a worker ────────────────────────────────────

function signUpload(body: unknown, account: MockAccount): MockResult {
  const parsed = signUploadBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const key = buildUploadKey(parsed.data.purpose, account.user.id, fakeUuid());
  const kind = parsed.data.contentType.startsWith('video/') ? 'video' : 'image';
  return ok(dataResponse(signUploadResponseSchema), {
    data: {
      key,
      uploadUrl: `https://api.cloudinary.com/v1_1/mock/${kind}/upload`,
      method: 'POST',
      fields: {
        api_key: 'mock',
        timestamp: String(Math.floor(Date.now() / 1000)),
        public_id: `mistri-dev/${key}`,
        type:
          parsed.data.purpose === 'AVATAR' || parsed.data.purpose === 'PORTFOLIO'
            ? 'upload'
            : 'authenticated',
        allowed_formats: 'jpg,png,webp',
        overwrite: 'false',
        signature: 'mock-signature',
      },
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    },
  });
}

/** POST /workers/apply: a customer applies, or a REJECTED worker applies again. */
function applyAsWorker(body: unknown, account: MockAccount): MockResult {
  if (account.worker && account.worker.status !== 'REJECTED') {
    return fail(409, 'WORKER_ALREADY_APPLIED', 'আপনার আবেদন আগেই জমা হয়েছে');
  }
  const parsed = applyWorkerBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const data = parsed.data;
  const userId = account.user.id;
  const badKey = (
    [
      ['nidFrontKey', data.nidFrontKey, 'NID'],
      ['nidBackKey', data.nidBackKey, 'NID'],
      ['avatarKey', data.avatarKey, 'AVATAR'],
      ['engineer', data.engineer?.certificateKey, 'CERTIFICATE'],
    ] as const
  ).find(([, key, purpose]) => key !== undefined && !isUploadKeyOwnedBy(key, purpose, userId));
  if (badKey) {
    return validationError([
      { code: 'custom', path: [badKey[0]], message: 'সঠিক ফাইল নয়', input: badKey[1] },
    ]);
  }
  const skills = MOCK_SKILLS.filter((skill) => data.skillIds.includes(skill.id));
  const areas = MOCK_AREAS.filter((area) => data.areaIds.includes(area.id));
  if (skills.length !== data.skillIds.length || areas.length !== data.areaIds.length) {
    return fail(400, 'VALIDATION_ERROR', 'কাজের বিভাগ বা এলাকা পাওয়া যায়নি');
  }
  const engineerSkill = skills.some((skill) => skill.group === 'ENGINEER');
  if (engineerSkill !== Boolean(data.engineer)) {
    return validationError([
      {
        code: 'custom',
        path: ['engineer'],
        message: engineerSkill
          ? 'ইঞ্জিনিয়ারের তথ্য আর ডিগ্রির সার্টিফিকেট দিন'
          : 'ইঞ্জিনিয়ার বিভাগ বাছলে তবেই এই তথ্য লাগে',
        input: data.engineer,
      },
    ]);
  }
  if (db.accounts.some((other) => other !== account && other.nid === data.nidNumber)) {
    return fail(409, 'NID_ALREADY_REGISTERED', 'এই NID দিয়ে আগেই একজন মিস্ত্রী নিবন্ধিত আছেন');
  }
  const now = new Date().toISOString();
  account.nid = data.nidNumber;
  account.user = { ...account.user, role: 'WORKER' };
  account.worker = {
    ...worker(account.user, 'PENDING_VERIFICATION', null),
    createdAt: account.worker?.createdAt ?? now,
    skills,
    areas,
    experienceYears: data.experienceYears,
    training: data.training ?? null,
    bio: data.bio ?? null,
    dailyRate: data.dailyRate ?? null,
    contractNote: data.contractNote ?? null,
    engineer: data.engineer
      ? {
          degree: data.engineer.degree,
          institution: data.engineer.institution,
          passingYear: data.engineer.passingYear,
          membershipNo: data.engineer.membershipNo ?? null,
          consultationFee: data.engineer.consultationFee ?? null,
        }
      : null,
  };
  return ok(dataResponse(myWorkerProfileSchema), { data: account.worker }, 201);
}

/** PATCH /workers/me and the portfolio routes. Any worker status may edit (no new review). */
function ownProfileRoute(
  method: string,
  path: string,
  body: unknown,
  account: MockAccount,
  worker: MyWorkerProfile,
): MockResult | null {
  const save = (next: MyWorkerProfile) => {
    account.worker = next;
    return next;
  };

  if (method === 'PATCH' && path === '/workers/me') {
    const parsed = updateWorkerProfileBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { skillIds, areaIds, engineer, ...fields } = parsed.data;
    const skills = skillIds && MOCK_SKILLS.filter((skill) => skillIds.includes(skill.id));
    const areas = areaIds && MOCK_AREAS.filter((area) => areaIds.includes(area.id));
    if (skills?.length !== skillIds?.length || areas?.length !== areaIds?.length) {
      return fail(400, 'VALIDATION_ERROR', 'কাজের বিভাগ বা এলাকা পাওয়া যায়নি');
    }
    const engineerSkill = (skills ?? worker.skills).some((skill) => skill.group === 'ENGINEER');
    if ((engineerSkill && !worker.engineer) || (engineer && !engineerSkill)) {
      const refused = Boolean(engineer && !engineerSkill);
      return validationError([
        {
          code: 'custom',
          path: [refused ? 'engineer' : 'skillIds'],
          message: refused
            ? 'ইঞ্জিনিয়ার বিভাগ বাছলে তবেই এই তথ্য লাগে'
            : 'ইঞ্জিনিয়ার বিভাগের জন্য ডিগ্রির সার্টিফিকেটসহ আবেদন লাগে',
          input: refused ? engineer : skillIds,
        },
      ]);
    }
    const nextEngineer =
      engineerSkill && worker.engineer
        ? {
            ...worker.engineer,
            ...Object.fromEntries(
              Object.entries(engineer ?? {}).filter(([, value]) => value !== undefined),
            ),
          }
        : null;
    const changes = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    );
    const updated = save({
      ...worker,
      ...changes,
      ...(skills ? { skills } : {}),
      ...(areas ? { areas } : {}),
      engineer: nextEngineer,
    });
    return ok(dataResponse(myWorkerProfileSchema), { data: updated });
  }

  if (method === 'POST' && path === '/workers/me/portfolio') {
    const parsed = createPortfolioItemBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error.issues);
    if (!isUploadKeyOwnedBy(parsed.data.mediaKey, 'PORTFOLIO', account.user.id)) {
      return badUploadKey(['mediaKey'], parsed.data.mediaKey);
    }
    if (worker.portfolio.length >= PORTFOLIO_MAX_ITEMS) {
      return fail(409, 'PORTFOLIO_LIMIT_REACHED', 'সর্বোচ্চ ২০টা কাজের ছবি বা ভিডিও রাখা যায়');
    }
    const item = {
      id: fakeUuid(),
      mediaType: parsed.data.mediaType,
      url: mockUploadUrl(parsed.data.mediaKey),
      caption: parsed.data.caption ?? null,
      sortOrder: worker.portfolio.length,
      createdAt: new Date().toISOString(),
    };
    save({ ...worker, portfolio: [...worker.portfolio, item] });
    return ok(dataResponse(portfolioItemSchema), { data: item }, 201);
  }

  const match = /^\/workers\/me\/portfolio\/([0-9a-f-]{36})$/.exec(path);
  if (method === 'DELETE' && match) {
    const exists = worker.portfolio.some((item) => item.id === match[1]);
    if (!exists) return fail(404, 'NOT_FOUND', 'পাওয়া যায়নি');
    save({ ...worker, portfolio: worker.portfolio.filter((item) => item.id !== match[1]) });
    return { status: 204 };
  }
  return null;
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
    case 'GET /support-contact':
      // The public support number (also on the website), not personal data.
      return {
        status: 200,
        body: {
          data: {
            phone: '+8801326266399',
            whatsapp: null,
            email: null,
            address: null,
            hours: null,
          },
        },
      };
    case 'POST /auth/otp': {
      const parsed = sendOtpBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      const known = db.accounts.some((a) => a.user.phone === parsed.data.phone);
      if (parsed.data.purpose === 'REGISTER' && known) {
        return fail(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
      }
      if (parsed.data.purpose === 'RESET_PASSWORD' && !known) {
        return fail(404, 'NOT_FOUND', 'এই নম্বরে কোনো অ্যাকাউন্ট নেই');
      }
      return { status: 200, body: { data: { sent: false } } };
    }
    case 'POST /auth/password/reset': {
      const parsed = resetPasswordBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      if (parsed.data.otp !== MOCK_OTP) return invalidOtp();
      const account = db.accounts.find((a) => a.user.phone === parsed.data.phone);
      if (!account) return fail(404, 'NOT_FOUND', 'এই নম্বরে কোনো অ্যাকাউন্ট নেই');
      account.password = parsed.data.newPassword;
      account.user = { ...account.user, mustChangePassword: false };
      return issueTokens(account);
    }
    case 'POST /auth/register': {
      const parsed = registerBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      if (parsed.data.otp !== MOCK_OTP) return invalidOtp();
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
    case 'DELETE /me': {
      const parsed = deleteMeBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      if (parsed.data.password !== account.password) {
        return fail(400, 'VALIDATION_ERROR', 'পাসওয়ার্ড ভুল');
      }
      accounts.splice(accounts.indexOf(account), 1);
      return { status: 204 };
    }
  }

  if (key === 'POST /uploads/sign') return signUpload(body, account);

  if (path === '/bookings' || path.startsWith('/bookings/')) {
    if (account.user.role === 'WORKER' && account.worker?.status !== 'APPROVED') {
      return fail(403, 'WORKER_NOT_APPROVED', 'আপনার মিস্ত্রী অ্যাকাউন্ট এখনো অনুমোদিত হয়নি');
    }
    const viewer = {
      userId: account.user.id,
      role: account.user.role,
      name: account.user.name,
      phone: account.user.phone,
      workerId: account.worker?.id,
    };
    const answer = bookingRoute(method, path, body, query, viewer, db.bookings, (booking) =>
      recordCommission(db.money, booking),
    );
    if (answer) return answer;
  }
  const money = moneyRoute(
    method,
    path,
    body,
    query,
    {
      userId: account.user.id,
      workerId: account.worker?.status === 'APPROVED' ? account.worker.id : null,
    },
    db.money,
  );
  if (money) return money;
  if (key === 'POST /workers/apply') return applyAsWorker(body, account);

  if (path.startsWith('/workers/me')) {
    if (!account.worker) return fail(403, 'FORBIDDEN', 'শুধু মিস্ত্রীদের জন্য');
    const own = ownProfileRoute(method, path, body, account, account.worker);
    if (own) return own;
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
        return ok(dataResponse(workerDashboardSchema), {
          data: {
            ...account.dashboard,
            thisMonthEarnings: earningsReport(db.money, account.worker.id, {}).summary.net,
            commission: dashboardCommission(db.money, account.worker.id),
          },
        });
      case 'GET /workers/me/earnings': {
        if (approved && !account.dashboard) {
          return fail(500, 'INTERNAL_ERROR', 'সার্ভারে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
        }
        if (!approved) return fail(403, 'WORKER_NOT_APPROVED', 'অনুমোদনের পরে এটা দেখা যাবে');
        const parsed = earningsQuerySchema.safeParse(query);
        if (!parsed.success) return validationError(parsed.error.issues);
        return ok(dataResponse(earningsResponseSchema), {
          data: earningsReport(db.money, account.worker.id, parsed.data),
        });
      }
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
