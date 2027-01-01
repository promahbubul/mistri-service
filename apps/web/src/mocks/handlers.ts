/**
 * Fake API for development and tests, built from the src/contracts contract (MSW).
 * It answers like the web BFF (src/server/bff.ts), not like the raw API: session routes return the
 * user without tokens and set the `mistri_session` cookie that proxy.ts reads.
 * Every response is parsed with the shared schema before it is sent, so a mock can never drift
 * from what the real API promises. Data is in memory and resets on reload.
 *
 * Fake users. They must pass bdPhoneSchema (013–019), so they look like real numbers: they live only
 * in this mock, and nothing ever calls or texts them.
 *   admin +8801300000100, customer +8801300000101, worker +8801300000102,
 *   customer who must change the password +8801300000103,
 *   worker whose application was rejected +8801300000104,
 *   approved worker with overdue commission +8801300000105,
 *   worker waiting for approval +8801300000106, manager +8801300000107; password MOCK_PASSWORD
 * Here any staff member may use every admin route; the page guard (page-access.ts) still keeps a
 * manager off the admin-only pages.
 * NID 1234567890 is taken (by the approved worker), to see NID_ALREADY_REGISTERED.
 * The customer has a booking in every status, most with the worker (see bookings.ts).
 * Worker 102 has dues, a payment waiting for the admin and a rejected one (see commissions.ts).
 * Uploads are signed but never sent anywhere: lib/upload skips Cloudinary while mocking.
 */
import {
  adminCreateWorkerBodySchema,
  adminCreateWorkerResponseSchema,
  type AdminWorker,
  adminUpdateCustomerBodySchema,
  createStaffBodySchema,
  createStaffResponseSchema,
  isStaff,
  staffMemberSchema,
  updateStaffBodySchema,
  adminCreateCustomerBodySchema,
  adminCreateCustomerResponseSchema,
  DEFAULT_COMMISSION_SETTINGS,
  applyWorkerBodySchema,
  createPortfolioItemBodySchema,
  PORTFOLIO_MAX_ITEMS,
  updateMeBodySchema,
  portfolioItemSchema,
  updateAvailabilityBodySchema,
  updateWorkerProfileBodySchema,
  workerDashboardSchema,
  areaSchema,
  buildUploadKey,
  isUploadKeyOwnedBy,
  myWorkerProfileSchema,
  signUploadBodySchema,
  signUploadResponseSchema,
  type MyWorkerProfile,
  areaWithDescendants,
  changePasswordBodySchema,
  dataResponse,
  earningsQuerySchema,
  earningsResponseSchema,
  errorResponseSchema,
  listWorkersQuerySchema,
  loginBodySchema,
  meResponseSchema,
  paginatedResponse,
  registerBodySchema,
  resetPasswordBodySchema,
  adminResetPasswordBodySchema,
  sendOtpBodySchema,
  SHOP_ERROR_MESSAGES,
  shopSettingsSchema,
  updateShopSettingsBodySchema,
  adminCustomerSchema,
  adminListCustomersQuerySchema,
  adminResetPasswordResponseSchema,
  skillSchema,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
  canUploadPurpose,
  cloudinaryDeliveryType,
  type AdminProduct,
  type AdminReview,
  type ApiErrorCode,
  type AuthUser,
  type Review,
} from '@/contracts';
import { HttpResponse, http } from 'msw/http';
import { z } from 'zod';

import { webSessionResponseSchema } from '@/features/auth/schemas';
import { SESSION_COOKIE } from '@/server/session-cookies';

import {
  adminAccessBlocks,
  adminAccessSettings,
  adminContactSettings,
  createAdminAccessBlock,
  removeAdminAccessBlock,
  supportContact,
  updateAdminAccessSettings,
  updateAdminContactSettings,
} from './admin-access';
import { adminAuditRoute } from './admin-audit';
import {
  adminSmsLogs,
  adminSmsApiKey,
  adminSmsSettings,
  checkAdminSmsKey,
  adminSmsSummary,
  sendAdminTestSms,
  updateAdminSmsSettings,
} from './admin-sms';
import { adminCatalogRoute } from './admin-catalog';
import {
  adminComplaintRoute,
  complaintRoute,
  followDisputes,
  seedComplaints,
  type StoredComplaint,
} from './admin-complaints';
import { adminMoneyRoute } from './admin-money';
import { adminOrderRoute } from './admin-orders';
import { adminProductRoute } from './admin-products';
import { adminReportRoute } from './admin-reports';
import { adminStoreRoute, resetMockStores, storeSalesRoute } from './admin-stores';
import {
  adminContactMessageRoute,
  resetMockContactMessages,
  sendContactMessageRoute,
} from './contact-messages';
import { adminStats } from './admin-stats';
import { adminWorkerRoute } from './admin-workers';
import { adminBookingRoute } from './admin-bookings';
import { bookingRoute, seedBookings, type BookingListener, type StoredBooking } from './bookings';
import {
  dueSummary,
  earningsReport,
  moneyRoute,
  recordCommission,
  seedMoney,
  type MoneyStore,
} from './commissions';
import {
  bySortOrder,
  MOCK_AREAS,
  MOCK_SKILLS,
  MOCK_WORKERS,
  mockReviews,
  resetMockCatalog,
} from './catalog-data';
import {
  announcementRoute,
  bookingEvent,
  complaintEvent,
  notificationRoute,
  notify,
  orderEvent,
  seedNotifications,
  type NotifyInput,
  type StoredNotification,
} from './notifications';
import {
  MOCK_PRODUCTS,
  MOCK_SHOP_SETTINGS,
  productById,
  productPage,
  resetMockShopSettings,
} from './shop';
import { adminReviewRoute, reviewRoute, seedAdminReviews, toAdminReview } from './reviews';
import { orderRoute, seedOrders, type StoredOrder } from './shop-orders';
import { mockUploadUrl } from './uploads';

export const MOCK_PASSWORD = 'mock-password';
const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;

interface MockUser {
  user: AuthUser;
  password: string;
  worker?: MyWorkerProfile;
  /** Plain NID number; the real api stores only ciphertext + hash. */
  nid?: string;
}

/** A worker profile for a mock user, starting from the first search worker's details. */
function workerProfile(user: AuthUser, status: MyWorkerProfile['status']): MyWorkerProfile {
  const base = MOCK_WORKERS[0]!;
  const approved = status === 'APPROVED';
  return {
    ...base,
    id: `0193b3c4-0000-7000-8000-000000001${user.phone.slice(-3)}`,
    name: user.name ?? '',
    workerCode: approved ? base.workerCode : null,
    approvedAt: approved ? base.approvedAt : null,
    availability: approved ? base.availability : 'OFFLINE',
    avgRating: approved ? base.avgRating : 0,
    ratingCount: approved ? base.ratingCount : 0,
    totalJobs: approved ? base.totalJobs : 0,
    portfolio: approved ? base.portfolio : [],
    status,
    rejectionReason: null,
    createdAt: user.createdAt,
  };
}

function seedUsers(): MockUser[] {
  const createdAt = '2026-12-01T04:00:00.000Z';
  const users: MockUser[] = [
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
    {
      password: MOCK_PASSWORD,
      user: {
        id: '0193b3c4-0000-7000-8000-000000000104',
        phone: '+8801300000104',
        name: 'বাতিল আবেদন',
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
        id: '0193b3c4-0000-7000-8000-000000000105',
        phone: '+8801300000105',
        name: 'রফিক মিয়া',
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
        id: '0193b3c4-0000-7000-8000-000000000106',
        phone: '+8801300000106',
        name: 'নতুন মিস্ত্রী',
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
        id: '0193b3c4-0000-7000-8000-000000000107',
        phone: '+8801300000107',
        name: 'নকল ম্যানেজার',
        role: 'MANAGER',
        status: 'ACTIVE',
        avatarUrl: null,
        mustChangePassword: false,
        createdAt,
      },
    },
  ];
  const [, , worker, , rejected, overdue, waiting] = users;
  if (worker)
    Object.assign(worker, { nid: '1234567890', worker: workerProfile(worker.user, 'APPROVED') });
  if (waiting) {
    waiting.nid = '1122334455';
    waiting.worker = workerProfile(waiting.user, 'PENDING_VERIFICATION');
  }
  if (overdue) {
    overdue.nid = '5544332211';
    overdue.worker = { ...workerProfile(overdue.user, 'APPROVED'), workerCode: 'M247-105' };
  }
  if (rejected) {
    rejected.nid = '9876543210';
    rejected.worker = {
      ...workerProfile(rejected.user, 'REJECTED'),
      rejectionReason: 'NID-এর ছবি ঝাপসা। পরিষ্কার ছবি দিয়ে আবার আবেদন করুন।',
    };
  }
  return users;
}

/** Bookings of the customer (…101), most of them with the approved worker (…102). */
function seedBookingsFor(users: MockUser[]): StoredBooking[] {
  const person = (n: number) => {
    const found = users.find((u) => u.user.phone === `+8801300000${n}`);
    if (!found) throw new Error(`No mock user ${n}`);
    return found;
  };
  const contact = ({ user }: MockUser) => ({ id: user.id, name: user.name, phone: user.phone });
  const worker = ({ user, worker: profile }: MockUser) => ({
    id: profile?.id ?? '',
    workerCode: profile?.workerCode ?? null,
    name: user.name,
    avatarUrl: null,
    phone: user.phone,
  });
  return seedBookings(
    contact(person(101)),
    contact(person(103)),
    worker(person(102)),
    worker(person(105)),
  );
}

/** Commissions of worker 102 (one of them for the confirmed seed booking) and 105. */
function seedMoneyFor(users: MockUser[], bookings: StoredBooking[]): MoneyStore {
  const account = (n: number) => users.find((u) => u.user.phone === `+8801300000${n}`);
  return seedMoney(
    {
      workerId: account(102)?.worker?.id ?? '',
      phone: account(102)?.user.phone ?? '',
      confirmedBooking: bookings.find((b) => b.status === 'CONFIRMED'),
    },
    {
      workerId: account(105)?.worker?.id ?? '',
      userId: account(105)?.user.id ?? '',
      phone: account(105)?.user.phone ?? '',
    },
  );
}

/** Shop orders of the customer (101) and the approved worker (102). */
function seedOrdersFor(users: MockUser[]): StoredOrder[] {
  const account = (n: number) => users.find((u) => u.user.phone === `+8801300000${n}`)!.user;
  return seedOrders(account(101), account(102));
}

/** In-memory state behind the handlers. Tests call `resetMockDb()` between cases. */
const db: {
  users: MockUser[];
  signedInUserId: string | null;
  bookings: StoredBooking[];
  complaints: StoredComplaint[];
  money: MoneyStore;
  orders: StoredOrder[];
  products: AdminProduct[];
  notifications: StoredNotification[];
  reviews: Review[];
  /** The same ones as the staff see them, with two old ones. */
  adminReviews: AdminReview[];
} = {
  users: seedUsers(),
  signedInUserId: null,
  bookings: [],
  complaints: [],
  money: {
    commissions: [],
    settlements: [],
    settings: DEFAULT_COMMISSION_SETTINGS,
    paymentAccounts: {},
  },
  orders: [],
  products: [],
  notifications: [],
  reviews: [],
  adminReviews: [],
};
resetMockDb();

export function resetMockDb(): void {
  resetMockCatalog();
  resetMockShopSettings();
  resetMockStores();
  resetMockContactMessages();
  db.users = seedUsers();
  db.signedInUserId = null;
  db.bookings = seedBookingsFor(db.users);
  db.complaints = seedComplaints(db.users, db.bookings);
  db.money = seedMoneyFor(db.users, db.bookings);
  db.orders = seedOrdersFor(db.users);
  db.products = [...MOCK_PRODUCTS];
  db.reviews = [];
  db.adminReviews = seedAdminReviews(db.bookings);
  db.notifications = seedNotifications(db.users, db.bookings, db.orders, db.complaints);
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
const signedInAccount = () => db.users.find((u) => u.user.id === db.signedInUserId);
const UNAUTHENTICATED = () => error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');

/** POST /workers/apply: a customer applies, or a REJECTED worker applies again. */
/** `byId` is who uploaded the files: the staff member, or the worker. */
function applyAsWorker(account: MockUser, body: unknown, byId = account.user.id) {
  if (account.worker && account.worker.status !== 'REJECTED') {
    return error(409, 'WORKER_ALREADY_APPLIED', 'আপনার আবেদন আগেই জমা হয়েছে');
  }
  const parsed = applyWorkerBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const data = parsed.data;
  const keys = [
    ['nidFrontKey', data.nidFrontKey, 'NID'],
    ['nidBackKey', data.nidBackKey, 'NID'],
    ['avatarKey', data.avatarKey, 'AVATAR'],
    ['engineer.certificateKey', data.engineer?.certificateKey, 'CERTIFICATE'],
  ] as const;
  const bad = keys.find(
    ([, key, purpose]) => key !== undefined && !isUploadKeyOwnedBy(key, purpose, byId),
  );
  if (bad) {
    return error(400, 'VALIDATION_ERROR', 'তথ্যে ভুল আছে', [
      { path: bad[0], message: 'সঠিক ফাইল নয়' },
    ]);
  }
  const skills = MOCK_SKILLS.filter((skill) => data.skillIds.includes(skill.id));
  const areas = MOCK_AREAS.filter((area) => data.areaIds.includes(area.id));
  if (skills.length !== data.skillIds.length || areas.length !== data.areaIds.length) {
    return error(400, 'VALIDATION_ERROR', 'কাজের বিভাগ বা এলাকা পাওয়া যায়নি');
  }
  const engineerSkill = skills.some((skill) => skill.group === 'ENGINEER');
  if (engineerSkill !== Boolean(data.engineer)) {
    return error(400, 'VALIDATION_ERROR', 'তথ্যে ভুল আছে', [
      {
        path: 'body.engineer',
        message: engineerSkill
          ? 'ইঞ্জিনিয়ারের তথ্য আর ডিগ্রির সার্টিফিকেট দিন'
          : 'ইঞ্জিনিয়ার বিভাগ বাছলে তবেই এই তথ্য লাগে',
      },
    ]);
  }
  if (db.users.some((other) => other !== account && other.nid === data.nidNumber)) {
    return error(409, 'NID_ALREADY_REGISTERED', 'এই NID দিয়ে আগেই একজন মিস্ত্রী নিবন্ধিত আছেন');
  }
  account.nid = data.nidNumber;
  account.user = { ...account.user, role: 'WORKER' };
  account.worker = {
    ...workerProfile(account.user, 'PENDING_VERIFICATION'),
    createdAt: account.worker?.createdAt ?? new Date().toISOString(),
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
  return json(dataResponse(myWorkerProfileSchema), { data: account.worker }, 201);
}

const tell = (event: NotifyInput | null) => {
  if (event) notify(db.notifications, db.users, event);
};

/** A confirmed job adds its commission; every change tells the people it concerns. */
const bookingChanged: BookingListener = (booking, action, workerId) => {
  if (booking.status === 'CONFIRMED') recordCommission(db.money, booking);
  const commission = db.money.commissions.find((c) => c.bookingId === booking.id)?.amount;
  tell(bookingEvent(booking, action, workerId, db.users, commission));
};

/** The order or complaint that was made or changed, when the answer is a success. */
function changedRow<T extends { id: string }>(
  { status, body }: { status: number; body: unknown },
  rows: readonly T[],
): T | undefined {
  if (status >= 300) return undefined;
  const { data } = body as { data: { id?: string } };
  return rows.find((row) => row.id === data.id);
}

/** Every /orders route: the caller's own shop orders. */
async function ordersRoute(request: Request, path: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  const body: unknown = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const result = orderRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    account.user,
    db.orders,
    db.money,
    db.products,
  );
  const order = request.method === 'POST' ? changedRow(result, db.orders) : undefined;
  if (order) tell(orderEvent(order, path.split('/')[3] ?? '', account.user.id));
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** Every /bookings route: the caller's own bookings (customer) or jobs (worker). */
async function bookingsRoute(request: Request, path: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (account.user.role === 'WORKER' && account.worker?.status !== 'APPROVED') {
    return error(403, 'WORKER_NOT_APPROVED', 'আপনার মিস্ত্রী অ্যাকাউন্ট এখনো অনুমোদিত হয়নি');
  }
  const body: unknown = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const result = bookingRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    {
      userId: account.user.id,
      role: account.user.role,
      name: account.user.name,
      phone: account.user.phone,
      workerId: account.worker?.id,
    },
    db.bookings,
    bookingChanged,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  if (result.status === 204) return new HttpResponse(null, { status: 204 });
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** Commissions, settlements and the platform's payment accounts. */
async function moneyRequest(request: Request, path: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  const body: unknown = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const result = moneyRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    {
      userId: account.user.id,
      workerId: account.worker?.status === 'APPROVED' ? account.worker.id : null,
    },
    db.money,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's side of the same money: every worker's payments and commissions. */
async function adminMoneyRequest(request: Request, path: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method !== 'GET' ? await request.json().catch(() => ({})) : {};
  const result = adminMoneyRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    db.users.flatMap(({ user, worker }) =>
      worker
        ? [{ id: worker.id, workerCode: worker.workerCode, name: user.name, phone: user.phone }]
        : [],
    ),
    db.money,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's booking pages; `path` is what follows /admin/bookings. */
async function adminBookingsRequest(request: Request, path = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method !== 'GET' ? await request.json().catch(() => ({})) : {};
  const { id: userId, role, name, phone } = account.user;
  const result = adminBookingRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    { userId, role, name, phone },
    db.bookings,
    db.users,
    bookingChanged,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The caller's own complaints. */
async function complaintsRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  const body: unknown = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const result = complaintRoute(
    request.method,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    account,
    db.complaints,
    db.bookings,
    db.users,
  );
  const complaint = request.method === 'POST' ? changedRow(result, db.complaints) : undefined;
  if (complaint) tell(complaintEvent(complaint, account.user.id));
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's complaints; `id` is what follows /admin/complaints. */
async function adminComplaintsRequest(request: Request, id = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method === 'PATCH' ? await request.json().catch(() => ({})) : {};
  const result = adminComplaintRoute(
    request.method,
    id,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    { id: account.user.id, name: account.user.name },
    db.complaints,
    db.bookings,
    db.users,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  const complaint = request.method === 'PATCH' ? changedRow(result, db.complaints) : undefined;
  // Only the decision is sent, not that somebody is looking at it.
  if (complaint?.resolvedAt) tell(complaintEvent(complaint, account.user.id));
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The caller's own notifications; `path` is what follows /notifications. */
function notificationsRequest(request: Request, path = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  const result = notificationRoute(
    request.method,
    path,
    Object.fromEntries(new URL(request.url).searchParams),
    account.user.id,
    db.notifications,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's side of the shop orders; `path` is what follows /admin/orders. */
async function adminOrdersRequest(request: Request, path = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method !== 'GET' ? await request.json().catch(() => ({})) : {};
  const result = adminOrderRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    { id: account.user.id, name: account.user.name },
    db.orders,
    db.products,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  const order = request.method === 'POST' ? changedRow(result, db.orders) : undefined;
  const { note } = body as { note?: string };
  if (order) tell(orderEvent(order, path.split('/')[1] ?? '', account.user.id, note));
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** POST /admin/notifications: the admin only, not a manager. */
async function announcementRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (account.user.role !== 'ADMIN') return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const { status, body } = announcementRoute(
    await request.json().catch(() => ({})),
    db.notifications,
    db.users,
  );
  return HttpResponse.json(body as Record<string, unknown>, { status });
}

/** The staff's reviews; `id` is what follows /admin/reviews. */
async function adminReviewsRequest(request: Request, id = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const { status, body } = adminReviewRoute(
    id,
    id ? await request.json().catch(() => ({})) : {},
    Object.fromEntries(new URL(request.url).searchParams),
    db.adminReviews,
  );
  return HttpResponse.json(body as Record<string, unknown>, { status });
}

/** The admin's shop products; `id` is what follows /admin/products. */
async function adminProductsRequest(request: Request, id = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method === 'GET' ? {} : await request.json().catch(() => ({}));
  const result = adminProductRoute(
    request.method,
    id,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    account.user.id,
    account.user.role,
    db.products,
    db.orders.some((order) => order.items.some((item) => item.productId === id)),
  );
  if (result.status === 204) return new HttpResponse(null, { status: 204 });
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The stores the shop's products come from; `id` is what follows /admin/stores. */
async function adminStoresRequest(request: Request, id = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method === 'GET' ? {} : await request.json().catch(() => ({}));
  const result = adminStoreRoute(
    request.method,
    id,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    db.products,
    db.orders,
  );
  if (result.status === 204) return new HttpResponse(null, { status: 204 });
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The public contact form: no login. */
async function sendContactMessageRequest(request: Request) {
  const result = sendContactMessageRoute(await request.json().catch(() => ({})));
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** Contact form messages for staff; `id` is what follows /admin/contact-messages. */
async function adminContactMessagesRequest(request: Request, id = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method === 'GET' ? {} : await request.json().catch(() => ({}));
  const result = adminContactMessageRoute(
    request.method,
    id,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    { id: account.user.id, name: account.user.name },
  );
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** Sales and profit per store: the admin only. */
function storeSalesRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (account.user.role !== 'ADMIN') return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const result = storeSalesRoute(
    Object.fromEntries(new URL(request.url).searchParams),
    db.products,
    db.orders,
  );
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's work categories and areas. */
async function adminCatalogRequest(request: Request, kind: 'skills' | 'areas', id = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method === 'GET' ? {} : await request.json().catch(() => ({}));
  const used =
    kind === 'skills'
      ? db.bookings.some((b) => b.skill.id === Number(id)) ||
        db.products.some((p) => p.skills.some((skill) => skill.id === Number(id))) ||
        MOCK_WORKERS.some((w) => w.skills.some((skill) => skill.id === Number(id)))
      : db.bookings.some((b) => b.area?.id === Number(id)) ||
        MOCK_WORKERS.some((w) => w.areas.some((area) => area.id === Number(id)));
  const result = adminCatalogRoute(kind, request.method, id, body, used);
  if (result.status === 204) return new HttpResponse(null, { status: 204 });
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** A new temporary password; the old one stops working. */
/** GET /admin/users: the customers, newest first, `q` in name or phone. */
function adminCustomersRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const query = adminListCustomersQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return validationError(query.error.issues);
  const { q, status, cursor, limit } = query.data;
  const customers = db.users
    .map(({ user }) => user)
    .filter((user) => user.role === 'CUSTOMER' && (!status || user.status === status))
    .filter((user) => !q || (user.name ?? '').includes(q) || user.phone.includes(q))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((user) => ({
      id: user.id,
      phone: user.phone,
      name: user.name,
      status: user.status,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      lastLoginAt: null,
      bookingCount: db.bookings.filter((b) => b.customer.id === user.id).length,
      orderCount: db.orders.filter((o) => o.buyer.id === user.id).length,
    }));
  return json(paginatedResponse(adminCustomerSchema), page(customers, cursor, limit));
}

async function resetPasswordRequest(request: Request, userId: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  if (account.user.id === userId) {
    return error(400, 'VALIDATION_ERROR', 'নিজের পাসওয়ার্ড প্রোফাইল থেকে বদলান');
  }
  const target = db.users.find(({ user }) => user.id === userId);
  if (!target) return error(404, 'NOT_FOUND', 'ইউজার পাওয়া যায়নি');
  // A manager must not take over a staff account.
  if (account.user.role !== 'ADMIN' && isStaff(target.user.role)) {
    return error(403, 'FORBIDDEN', 'স্টাফের পাসওয়ার্ড শুধু অ্যাডমিন রিসেট করতে পারেন');
  }
  const body = adminResetPasswordBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return validationError(body.error.issues);
  const temporaryPassword = body.data.newPassword ?? `mock${crypto.randomUUID().slice(0, 6)}`;
  target.password = temporaryPassword;
  target.user = { ...target.user, mustChangePassword: true };
  return json(dataResponse(adminResetPasswordResponseSchema), { data: { temporaryPassword } });
}

async function shopSettingsRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body = updateShopSettingsBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return validationError(body.error.issues);
  Object.assign(MOCK_SHOP_SETTINGS, body.data);
  return json(dataResponse(shopSettingsSchema), { data: MOCK_SHOP_SETTINGS });
}

const toCustomer = (user: AuthUser) => ({
  id: user.id,
  phone: user.phone,
  name: user.name,
  status: user.status,
  avatarUrl: user.avatarUrl,
  createdAt: user.createdAt,
  lastLoginAt: null,
  bookingCount: db.bookings.filter((b) => b.customer.id === user.id).length,
  orderCount: db.orders.filter((o) => o.buyer.id === user.id).length,
});

/** GET /admin/users/:id */
function customerRequest(id: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু স্টাফের জন্য');
  const target = db.users.find(({ user }) => user.id === id && user.role === 'CUSTOMER');
  if (!target) return error(404, 'NOT_FOUND', 'ইউজার পাওয়া যায়নি');
  return json(dataResponse(adminCustomerSchema), { data: toCustomer(target.user) });
}

/** PATCH /admin/users/:id: name, photo, block and, for an ADMIN, the phone number. */
async function updateCustomerRequest(request: Request, id: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু স্টাফের জন্য');
  const body = adminUpdateCustomerBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return validationError(body.error.issues);
  const target = db.users.find(({ user }) => user.id === id && user.role === 'CUSTOMER');
  if (!target) return error(404, 'NOT_FOUND', 'ইউজার পাওয়া যায়নি');
  const { name, phone, avatarKey, status } = body.data;
  if (phone && account.user.role !== 'ADMIN') {
    return error(403, 'FORBIDDEN', 'ফোন নম্বর শুধু অ্যাডমিন বদলাতে পারেন');
  }
  if (phone && db.users.some((u) => u !== target && u.user.phone === phone)) {
    return error(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
  }
  target.user = {
    ...target.user,
    name: name ?? target.user.name,
    phone: phone ?? target.user.phone,
    status: status ?? target.user.status,
    avatarUrl: avatarKey ? (mockUploadUrl(avatarKey) ?? null) : target.user.avatarUrl,
  };
  return json(dataResponse(adminCustomerSchema), { data: toCustomer(target.user) });
}

const toStaff = (user: AuthUser) =>
  staffMemberSchema.parse({
    id: user.id,
    phone: user.phone,
    name: user.name,
    role: user.role,
    status: user.status,
    lastLoginAt: null,
    createdAt: user.createdAt,
  });

const adminOnly = () => {
  const account = signedInAccount();
  if (!account) return { fail: UNAUTHENTICATED() };
  if (account.user.role !== 'ADMIN') {
    return { fail: error(403, 'FORBIDDEN', 'এই কাজের অনুমতি আপনার নেই') };
  }
  return { account };
};

/** GET /admin/staff */
function staffRequest() {
  const check = adminOnly();
  if (check.fail) return check.fail;
  const staff = db.users
    .map(({ user }) => user)
    .filter((user) => isStaff(user.role))
    .sort((a, b) => (a.role === b.role ? 0 : a.role === 'ADMIN' ? -1 : 1))
    .map(toStaff);
  return json(dataResponse(z.array(staffMemberSchema)), { data: staff });
}

/** POST /admin/staff: a customer is promoted, a new number gets a temporary password. */
async function createStaffRequest(request: Request) {
  const check = adminOnly();
  if (check.fail) return check.fail;
  const body = createStaffBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return validationError(body.error.issues);
  const existing = db.users.find(({ user }) => user.phone === body.data.phone);
  if (existing && existing.user.role !== 'CUSTOMER') {
    return error(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে মিস্ত্রী বা স্টাফের অ্যাকাউন্ট আছে');
  }
  let temporaryPassword: string | null = body.data.password ?? null;
  let user: AuthUser;
  if (existing) {
    existing.user = {
      ...existing.user,
      role: body.data.role,
      ...(temporaryPassword ? { mustChangePassword: true } : {}),
    };
    if (temporaryPassword) existing.password = temporaryPassword;
    user = existing.user;
  } else {
    temporaryPassword ??= `mock${crypto.randomUUID().slice(0, 6)}`;
    user = {
      id: crypto.randomUUID(),
      phone: body.data.phone,
      name: body.data.name,
      role: body.data.role,
      status: 'ACTIVE',
      avatarUrl: null,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push({ user, password: temporaryPassword });
  }
  return json(
    dataResponse(createStaffResponseSchema),
    { data: { staff: toStaff(user), temporaryPassword } },
    201,
  );
}

/** PATCH /admin/staff/:id: not yourself, never the last active admin. */
async function updateStaffRequest(request: Request, id: string) {
  const check = adminOnly();
  if (check.fail) return check.fail;
  const body = updateStaffBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return validationError(body.error.issues);
  const target = db.users.find(({ user }) => user.id === id && isStaff(user.role));
  if (!target) return error(404, 'NOT_FOUND', 'স্টাফ পাওয়া যায়নি');
  if ((body.data.role || body.data.status) && check.account.user.id === id) {
    return error(400, 'VALIDATION_ERROR', 'নিজের রোল বা অবস্থা বদলানো যায় না');
  }
  target.user = {
    ...target.user,
    ...(body.data.role ? { role: body.data.role } : {}),
    ...(body.data.status ? { status: body.data.status } : {}),
    ...(body.data.name ? { name: body.data.name } : {}),
  };
  return json(dataResponse(staffMemberSchema.nullable()), {
    data: isStaff(target.user.role) ? toStaff(target.user) : null,
  });
}

/** POST /admin/users: a customer account with a temporary password, no OTP. */
async function createCustomerRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body = adminCreateCustomerBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return validationError(body.error.issues);
  if (db.users.some((u) => u.user.phone === body.data.phone)) {
    return error(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
  }
  const user: AuthUser = {
    id: crypto.randomUUID(),
    phone: body.data.phone,
    name: body.data.name,
    role: 'CUSTOMER',
    status: 'ACTIVE',
    avatarUrl: null,
    mustChangePassword: true,
    createdAt: new Date().toISOString(),
  };
  const temporaryPassword = `mock${crypto.randomUUID().slice(0, 6)}`;
  db.users.push({ user, password: temporaryPassword });
  const customer = {
    id: user.id,
    phone: user.phone,
    name: user.name,
    status: user.status,
    avatarUrl: null,
    createdAt: user.createdAt,
    lastLoginAt: null,
    bookingCount: 0,
    orderCount: 0,
  };
  return json(
    dataResponse(adminCreateCustomerResponseSchema),
    { data: { customer, temporaryPassword } },
    201,
  );
}

/** The sign-up guard on the admin's SMS page: support number, limits and the block list. */
async function adminAccessRequest(
  request: Request,
  path: 'settings' | 'contact' | 'blocks',
  id?: string,
) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body =
    request.method === 'GET' || request.method === 'DELETE'
      ? undefined
      : await request.json().catch(() => ({}));
  if (request.method === 'DELETE' && id) {
    const failed = removeAdminAccessBlock(id);
    if (!failed) return new HttpResponse(null, { status: 204 });
    return HttpResponse.json(failed.body as Record<string, unknown>, { status: failed.status });
  }
  const result =
    path === 'contact'
      ? request.method === 'PUT'
        ? updateAdminContactSettings(body)
        : adminContactSettings()
      : path === 'settings'
        ? request.method === 'PUT'
          ? updateAdminAccessSettings(body)
          : adminAccessSettings()
        : request.method === 'POST'
          ? createAdminAccessBlock(body, {
              id: account.user.id,
              name: account.user.name ?? 'অ্যাডমিন',
            })
          : adminAccessBlocks(new URL(request.url).searchParams);
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's SMS page: settings, balance, log and a test SMS. */
async function adminSmsRequest(
  request: Request,
  path: 'settings' | 'api-key' | 'check' | 'summary' | 'logs' | 'test',
) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body = request.method === 'GET' ? undefined : await request.json().catch(() => ({}));
  const result =
    path === 'api-key'
      ? adminSmsApiKey()
      : path === 'check'
        ? checkAdminSmsKey(body)
        : path === 'summary'
          ? adminSmsSummary()
          : path === 'logs'
            ? adminSmsLogs(new URL(request.url).searchParams)
            : path === 'test'
              ? sendAdminTestSms(body, {
                  id: account.user.id,
                  name: account.user.name ?? 'অ্যাডমিন',
                })
              : request.method === 'PUT'
                ? updateAdminSmsSettings(body)
                : adminSmsSettings();
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's audit log. */
function adminAuditRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const result = adminAuditRoute(new URL(request.url).searchParams);
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's report files; a refusal is JSON. */
function adminReportRequest(request: Request, type: string) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const result = adminReportRoute(type, new URL(request.url).searchParams);
  if (result instanceof Response) return result;
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** The admin's worker pages; `path` is what follows /admin/workers. */
async function adminWorkersRequest(request: Request, path = '') {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
  const body: unknown = request.method === 'GET' ? {} : await request.json().catch(() => ({}));
  const result = adminWorkerRoute(
    request.method,
    path,
    body,
    Object.fromEntries(new URL(request.url).searchParams),
    account.user.id,
    db.users,
  );
  if (!result) return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  if (result.status === 204) return new HttpResponse(null, { status: 204 });
  return HttpResponse.json(result.body as Record<string, unknown>, { status: result.status });
}

/** POST /admin/workers: the staff apply for someone; a refused application leaves no account. */
async function createWorkerRequest(request: Request) {
  const account = signedInAccount();
  if (!account) return UNAUTHENTICATED();
  if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু স্টাফের জন্য');
  const input: unknown = await request.json().catch(() => ({}));
  const body = adminCreateWorkerBodySchema.safeParse(input);
  if (!body.success) return validationError(body.error.issues);
  const existing = db.users.find(({ user }) => user.phone === body.data.phone);
  if (existing && existing.user.role !== 'CUSTOMER') {
    return error(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
  }
  const temporaryPassword = existing ? null : `mock${crypto.randomUUID().slice(0, 6)}`;
  const target: MockUser = existing ?? {
    user: {
      id: crypto.randomUUID(),
      phone: body.data.phone,
      name: body.data.name,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      avatarUrl: null,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
    },
    password: temporaryPassword ?? '',
  };
  const { name, avatarKey } = body.data;
  const avatarUrl = avatarKey ? (mockUploadUrl(avatarKey) ?? null) : target.user.avatarUrl;
  target.user = { ...target.user, name, avatarUrl };
  const applied = applyAsWorker(target, input, account.user.id);
  if (!applied.ok) return applied;
  if (!existing) db.users.push(target);
  const shown = adminWorkerRoute('GET', target.worker?.id ?? '', {}, {}, account.user.id, db.users);
  const { data: worker } = shown?.body as { data: AdminWorker };
  return json(
    dataResponse(adminCreateWorkerResponseSchema),
    { data: { worker, temporaryPassword } },
    201,
  );
}

// ── Handlers ────────────────────────────────────────────────────────────

/** The default OTP of decision 0007, as the api's DEFAULT_OTP in .env.example. */
const MOCK_OTP = '123456';
const invalidOtp = () =>
  HttpResponse.json(
    {
      error: {
        code: 'INVALID_OTP',
        message: 'OTP ভুল',
        details: [{ path: 'body.otp', message: 'OTP ভুল' }],
      },
    },
    { status: 400 },
  );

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
      if (match.user.status === 'BLOCKED') {
        return error(403, 'USER_BLOCKED', 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে, সাপোর্টে যোগাযোগ করুন');
      }
      db.signedInUserId = match.user.id;
      return session(match.user);
    }),

    http.post(url('/auth/otp'), async ({ request }) => {
      const body = sendOtpBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      const known = db.users.some((u) => u.user.phone === body.data.phone);
      if (body.data.purpose === 'REGISTER' && known) {
        return error(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
      }
      if (body.data.purpose === 'RESET_PASSWORD' && !known) {
        return error(404, 'NOT_FOUND', 'এই নম্বরে কোনো অ্যাকাউন্ট নেই');
      }
      return HttpResponse.json({ data: { sent: false } });
    }),

    http.post(url('/auth/password/reset'), async ({ request }) => {
      const body = resetPasswordBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      if (body.data.otp !== MOCK_OTP) return invalidOtp();
      const match = db.users.find((u) => u.user.phone === body.data.phone);
      if (!match) return error(404, 'NOT_FOUND', 'এই নম্বরে কোনো অ্যাকাউন্ট নেই');
      match.password = body.data.newPassword;
      match.user = { ...match.user, mustChangePassword: false };
      db.signedInUserId = match.user.id;
      return session(match.user);
    }),

    http.post(url('/auth/register'), async ({ request }) => {
      const body = registerBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      if (body.data.otp !== MOCK_OTP) return invalidOtp();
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
      if (!user) {
        // Like the BFF: drop the role cookie too, or proxy.ts sends /login back to the dashboard,
        // which fails again, for ever. Happens on every reload, as the fake data is in memory.
        return HttpResponse.json(
          errorResponseSchema.parse({
            error: { code: 'UNAUTHENTICATED', message: 'আবার লগইন করুন' },
          }),
          { status: 401, headers: { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0` } },
        );
      }
      return session(user);
    }),

    http.post(url('/auth/logout'), () => {
      db.signedInUserId = null;
      return new HttpResponse(null, {
        status: 204,
        headers: { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0` },
      });
    }),

    http.patch(url('/me'), async ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      const body = updateMeBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      const { name = account.user.name, avatarKey } = body.data;
      if (avatarKey && !isUploadKeyOwnedBy(avatarKey, 'AVATAR', account.user.id)) {
        return error(400, 'VALIDATION_ERROR', 'তথ্যে ভুল আছে', [
          { path: 'avatarKey', message: 'সঠিক ফাইল নয়' },
        ]);
      }
      const avatarUrl = avatarKey
        ? (mockUploadUrl(avatarKey) ?? `https://res.cloudinary.com/mock/${avatarKey}`)
        : account.user.avatarUrl;
      account.user = { ...account.user, name, avatarUrl };
      if (account.worker) account.worker = { ...account.worker, name: name ?? '', avatarUrl };
      return json(dataResponse(meResponseSchema), { data: account.user });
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

    // ── Uploads and the worker's own profile (before /workers/:id, which would match "me") ──
    http.post(url('/uploads/sign'), async ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      const body = signUploadBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      if (!canUploadPurpose(body.data.purpose, account.user.role)) {
        return error(403, 'FORBIDDEN', 'এই ধরনের ছবি আপলোড করার অনুমতি নেই');
      }
      const key = buildUploadKey(body.data.purpose, account.user.id, crypto.randomUUID());
      const kind = body.data.contentType.startsWith('video/') ? 'video' : 'image';
      return json(dataResponse(signUploadResponseSchema), {
        data: {
          key,
          uploadUrl: `https://api.cloudinary.com/v1_1/mock/${kind}/upload`,
          method: 'POST',
          fields: {
            api_key: 'mock',
            timestamp: String(Math.floor(Date.now() / 1000)),
            public_id: `mistri-dev/${key}`,
            type: cloudinaryDeliveryType(body.data.purpose),
            allowed_formats: 'jpg,png,webp',
            overwrite: 'false',
            signature: 'mock-signature',
          },
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        },
      });
    }),

    http.post(url('/workers/apply'), async ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      return applyAsWorker(account, await request.json());
    }),

    http.patch(url('/workers/me'), async ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (!account.worker) return error(403, 'FORBIDDEN', 'শুধু মিস্ত্রীদের জন্য');
      const body = updateWorkerProfileBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      const { skillIds, areaIds, engineer, ...fields } = body.data;
      const skills = skillIds && MOCK_SKILLS.filter((skill) => skillIds.includes(skill.id));
      const areas = areaIds && MOCK_AREAS.filter((area) => areaIds.includes(area.id));
      if (skills?.length !== skillIds?.length || areas?.length !== areaIds?.length) {
        return error(400, 'VALIDATION_ERROR', 'কাজের বিভাগ বা এলাকা পাওয়া যায়নি');
      }
      const current = account.worker.engineer;
      const engineerSkill = (skills ?? account.worker.skills).some(
        (skill) => skill.group === 'ENGINEER',
      );
      if ((engineerSkill && !current) || (engineer && !engineerSkill)) {
        return error(400, 'VALIDATION_ERROR', 'তথ্যে ভুল আছে', [
          {
            path: engineer && !engineerSkill ? 'body.engineer' : 'body.skillIds',
            message:
              engineer && !engineerSkill
                ? 'ইঞ্জিনিয়ার বিভাগ বাছলে তবেই এই তথ্য লাগে'
                : 'ইঞ্জিনিয়ার বিভাগের জন্য ডিগ্রির সার্টিফিকেটসহ আবেদন লাগে',
          },
        ]);
      }
      const nextEngineer =
        engineerSkill && current
          ? {
              ...current,
              ...Object.fromEntries(
                Object.entries(engineer ?? {}).filter(([, value]) => value !== undefined),
              ),
            }
          : null;
      const changes = Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined),
      );
      account.worker = {
        ...account.worker,
        ...changes,
        ...(skills ? { skills } : {}),
        ...(areas ? { areas } : {}),
        engineer: nextEngineer,
      };
      return json(dataResponse(myWorkerProfileSchema), { data: account.worker });
    }),

    http.post(url('/workers/me/portfolio'), async ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (!account.worker) return error(403, 'FORBIDDEN', 'শুধু মিস্ত্রীদের জন্য');
      const body = createPortfolioItemBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      if (!isUploadKeyOwnedBy(body.data.mediaKey, 'PORTFOLIO', account.user.id)) {
        return error(400, 'VALIDATION_ERROR', 'তথ্যে ভুল আছে', [
          { path: 'mediaKey', message: 'সঠিক ফাইল নয়' },
        ]);
      }
      if (account.worker.portfolio.length >= PORTFOLIO_MAX_ITEMS) {
        return error(409, 'PORTFOLIO_LIMIT_REACHED', 'সর্বোচ্চ ২০টা কাজের ছবি বা ভিডিও রাখা যায়');
      }
      const item = {
        id: crypto.randomUUID(),
        mediaType: body.data.mediaType,
        url:
          mockUploadUrl(body.data.mediaKey) ??
          `https://res.cloudinary.com/mock/${body.data.mediaKey}`,
        caption: body.data.caption ?? null,
        sortOrder: account.worker.portfolio.length,
        createdAt: new Date().toISOString(),
      };
      account.worker = { ...account.worker, portfolio: [...account.worker.portfolio, item] };
      return json(dataResponse(portfolioItemSchema), { data: item }, 201);
    }),

    http.delete(url('/workers/me/portfolio/:id'), ({ params }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (!account.worker) return error(403, 'FORBIDDEN', 'শুধু মিস্ত্রীদের জন্য');
      if (!account.worker.portfolio.some((item) => item.id === params.id)) {
        return error(404, 'NOT_FOUND', 'পাওয়া যায়নি');
      }
      account.worker = {
        ...account.worker,
        portfolio: account.worker.portfolio.filter((item) => item.id !== params.id),
      };
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(url('/workers/me'), () => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (!account.worker) return error(403, 'FORBIDDEN', 'শুধু মিস্ত্রীদের জন্য');
      return json(dataResponse(myWorkerProfileSchema), { data: account.worker });
    }),

    // ── Public catalog and worker search ──
    http.get(url('/skills'), () =>
      json(dataResponse(z.array(skillSchema)), {
        data: MOCK_SKILLS.filter((skill) => skill.isActive).sort(bySortOrder),
      }),
    ),
    http.get(url('/areas'), () =>
      json(dataResponse(z.array(areaSchema)), { data: MOCK_AREAS.filter((area) => area.isActive) }),
    ),

    http.get(url('/products'), ({ request }) => {
      const body = productPage(db.products, Object.fromEntries(new URL(request.url).searchParams));
      return body ? HttpResponse.json(body) : validationError([]);
    }),
    http.get(url('/products/:id'), ({ params }) => {
      const body = productById(db.products, String(params.id));
      return body
        ? HttpResponse.json(body)
        : error(404, 'PRODUCT_NOT_FOUND', SHOP_ERROR_MESSAGES.PRODUCT_NOT_FOUND);
    }),

    http.get(url('/shop/settings'), () =>
      json(dataResponse(shopSettingsSchema), { data: MOCK_SHOP_SETTINGS }),
    ),
    http.get(url('/orders'), ({ request }) => ordersRoute(request, '/orders')),
    http.post(url('/orders'), ({ request }) => ordersRoute(request, '/orders')),
    http.get(url('/orders/:id'), ({ request, params }) =>
      ordersRoute(request, `/orders/${String(params.id)}`),
    ),
    http.post(url('/orders/:id/:action'), ({ request, params }) =>
      ordersRoute(request, `/orders/${String(params.id)}/${String(params.action)}`),
    ),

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
          (q.group === undefined || w.skills.some((s) => s.group === q.group)) &&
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

    // ── Bookings ──
    http.get(url('/bookings'), ({ request }) => bookingsRoute(request, '/bookings')),
    http.post(url('/bookings'), ({ request }) => bookingsRoute(request, '/bookings')),
    http.get(url('/bookings/:id'), ({ request, params }) =>
      bookingsRoute(request, `/bookings/${String(params.id)}`),
    ),
    http.post(url('/bookings/:id/review'), async ({ request, params }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      const { status, body } = reviewRoute(
        String(params.id),
        await request.json().catch(() => ({})),
        account.user,
        db.bookings,
        db.users,
        db.reviews,
        tell,
      );
      const review = status === 201 ? db.reviews.at(-1) : undefined;
      const booking = db.bookings.find((b) => b.id === review?.bookingId);
      if (review && booking) db.adminReviews.push(toAdminReview(review, booking));
      return HttpResponse.json(body as Record<string, unknown>, { status });
    }),
    http.post(url('/bookings/:id/:action'), ({ request, params }) =>
      bookingsRoute(request, `/bookings/${String(params.id)}/${String(params.action)}`),
    ),

    // ── Dashboard ──
    http.get(url('/workers/me/dashboard'), () => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      const worker = account.worker;
      if (worker?.status !== 'APPROVED') {
        return error(403, 'WORKER_NOT_APPROVED', 'অনুমোদনের পরে এটা দেখা যাবে');
      }
      const count = (...statuses: StoredBooking['status'][]) =>
        db.bookings.filter((b) => b.worker?.id === worker.id && statuses.includes(b.status)).length;
      const { dueTotal, dueCount, overdue } = dueSummary(db.money, worker.id);
      return json(dataResponse(workerDashboardSchema), {
        data: {
          newBookings: count('ASSIGNED'),
          activeBookings: count('ACCEPTED', 'IN_PROGRESS'),
          completedJobs: worker.totalJobs,
          thisMonthEarnings: earningsReport(db.money, worker.id, {}).summary.net,
          commission: { dueTotal, dueCount, overdue },
          rating: { avgRating: worker.avgRating, ratingCount: worker.ratingCount },
          availability: worker.availability,
        },
      });
    }),
    http.patch(url('/workers/me/availability'), async ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (account.worker?.status !== 'APPROVED') {
        return error(403, 'WORKER_NOT_APPROVED', 'অনুমোদনের পরে অনলাইন হতে পারবেন');
      }
      const body = updateAvailabilityBodySchema.safeParse(await request.json());
      if (!body.success) return validationError(body.error.issues);
      account.worker = { ...account.worker, availability: body.data.availability };
      return json(dataResponse(myWorkerProfileSchema), { data: account.worker });
    }),

    // ── Commissions and earnings ──
    http.get(url('/workers/me/earnings'), ({ request }) => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (account.worker?.status !== 'APPROVED') {
        return error(403, 'WORKER_NOT_APPROVED', 'অনুমোদনের পরে এটা দেখা যাবে');
      }
      const query = earningsQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!query.success) return validationError(query.error.issues);
      return json(dataResponse(earningsResponseSchema), {
        data: earningsReport(db.money, account.worker.id, query.data),
      });
    }),
    http.get(url('/commissions'), ({ request }) => moneyRequest(request, '/commissions')),
    http.post(url('/commissions/settlements'), ({ request }) =>
      moneyRequest(request, '/commissions/settlements'),
    ),
    http.get(url('/payment-accounts'), ({ request }) => moneyRequest(request, '/payment-accounts')),

    http.get(url('/admin/stats'), () => {
      const account = signedInAccount();
      if (!account) return UNAUTHENTICATED();
      if (!isStaff(account.user.role)) return error(403, 'FORBIDDEN', 'শুধু অ্যাডমিনের জন্য');
      followDisputes(db.complaints, db.bookings, db.users);
      const { status, body } = adminStats(
        db.bookings,
        db.complaints,
        db.users,
        db.money,
        db.orders,
        db.products,
      );
      return HttpResponse.json(body as Record<string, unknown>, { status });
    }),
    http.get(url('/admin/bookings'), ({ request }) => adminBookingsRequest(request)),
    http.post(url('/admin/bookings'), ({ request }) => adminBookingsRequest(request)),
    http.patch(url('/admin/bookings/:id'), ({ request, params }) =>
      adminBookingsRequest(request, String(params.id)),
    ),
    http.get(url('/admin/bookings/:id/candidates'), ({ request, params }) =>
      adminBookingsRequest(request, `${String(params.id)}/candidates`),
    ),
    http.post(url('/admin/bookings/:id/:action'), ({ request, params }) =>
      adminBookingsRequest(request, `${String(params.id)}/${String(params.action)}`),
    ),
    http.get(url('/notifications'), ({ request }) => notificationsRequest(request)),
    http.get(url('/notifications/unread-count'), ({ request }) =>
      notificationsRequest(request, 'unread-count'),
    ),
    http.post(url('/notifications/read-all'), ({ request }) =>
      notificationsRequest(request, 'read-all'),
    ),
    http.post(url('/notifications/:id/read'), ({ request, params }) =>
      notificationsRequest(request, `${String(params.id)}/read`),
    ),
    http.get(url('/complaints'), ({ request }) => complaintsRequest(request)),
    http.post(url('/complaints'), ({ request }) => complaintsRequest(request)),
    http.post(url('/admin/notifications'), ({ request }) => announcementRequest(request)),
    http.get(url('/admin/reviews'), ({ request }) => adminReviewsRequest(request)),
    http.patch(url('/admin/reviews/:id'), ({ request, params }) =>
      adminReviewsRequest(request, String(params.id)),
    ),
    http.get(url('/admin/complaints'), ({ request }) => adminComplaintsRequest(request)),
    http.get(url('/admin/complaints/:id'), ({ request, params }) =>
      adminComplaintsRequest(request, String(params.id)),
    ),
    http.get(url('/admin/settlements/:id'), ({ request, params }) =>
      adminMoneyRequest(request, `/admin/settlements/${String(params.id)}`),
    ),
    http.patch(url('/admin/complaints/:id'), ({ request, params }) =>
      adminComplaintsRequest(request, String(params.id)),
    ),
    http.get(url('/admin/orders'), ({ request }) => adminOrdersRequest(request)),
    http.patch(url('/admin/orders/:id'), ({ request, params }) =>
      adminOrdersRequest(request, String(params.id)),
    ),
    http.get(url('/admin/orders/:id'), ({ request, params }) =>
      adminOrdersRequest(request, String(params.id)),
    ),
    http.post(url('/admin/orders/:id/:action'), ({ request, params }) =>
      adminOrdersRequest(request, `${String(params.id)}/${String(params.action)}`),
    ),
    http.get(url('/admin/products'), ({ request }) => adminProductsRequest(request)),
    http.post(url('/admin/products'), ({ request }) => adminProductsRequest(request)),
    http.patch(url('/admin/products/:id'), ({ request, params }) =>
      adminProductsRequest(request, String(params.id)),
    ),
    http.delete(url('/admin/products/:id'), ({ request, params }) =>
      adminProductsRequest(request, String(params.id)),
    ),
    http.get(url('/admin/stores/sales'), ({ request }) => storeSalesRequest(request)),
    http.post(url('/contact-messages'), ({ request }) => sendContactMessageRequest(request)),
    http.get(url('/admin/contact-messages'), ({ request }) => adminContactMessagesRequest(request)),
    http.patch(url('/admin/contact-messages/:id'), ({ request, params }) =>
      adminContactMessagesRequest(request, String(params.id)),
    ),
    http.get(url('/admin/stores'), ({ request }) => adminStoresRequest(request)),
    http.post(url('/admin/stores'), ({ request }) => adminStoresRequest(request)),
    http.patch(url('/admin/stores/:id'), ({ request, params }) =>
      adminStoresRequest(request, String(params.id)),
    ),
    http.delete(url('/admin/stores/:id'), ({ request, params }) =>
      adminStoresRequest(request, String(params.id)),
    ),
    ...(['skills', 'areas'] as const).flatMap((kind) => [
      http.get(url(`/admin/${kind}`), ({ request }) => adminCatalogRequest(request, kind)),
      http.post(url(`/admin/${kind}`), ({ request }) => adminCatalogRequest(request, kind)),
      http.patch(url(`/admin/${kind}/:id`), ({ request, params }) =>
        adminCatalogRequest(request, kind, String(params.id)),
      ),
      http.delete(url(`/admin/${kind}/:id`), ({ request, params }) =>
        adminCatalogRequest(request, kind, String(params.id)),
      ),
    ]),
    http.get(url('/admin/users'), ({ request }) => adminCustomersRequest(request)),
    http.post(url('/admin/users'), ({ request }) => createCustomerRequest(request)),
    http.get(url('/support-contact'), () => HttpResponse.json({ data: supportContact() })),
    http.get(url('/admin/settings/access'), ({ request }) =>
      adminAccessRequest(request, 'settings'),
    ),
    http.put(url('/admin/settings/access'), ({ request }) =>
      adminAccessRequest(request, 'settings'),
    ),
    http.get(url('/admin/settings/contact'), ({ request }) =>
      adminAccessRequest(request, 'contact'),
    ),
    http.put(url('/admin/settings/contact'), ({ request }) =>
      adminAccessRequest(request, 'contact'),
    ),
    http.get(url('/admin/access-blocks'), ({ request }) => adminAccessRequest(request, 'blocks')),
    http.post(url('/admin/access-blocks'), ({ request }) => adminAccessRequest(request, 'blocks')),
    http.delete(url('/admin/access-blocks/:id'), ({ request, params }) =>
      adminAccessRequest(request, 'blocks', String(params.id)),
    ),
    http.post(url('/admin/users/:id/reset-password'), ({ request, params }) =>
      resetPasswordRequest(request, String(params.id)),
    ),
    http.patch(url('/admin/shop/settings'), ({ request }) => shopSettingsRequest(request)),
    http.get(url('/admin/audit-logs'), ({ request }) => adminAuditRequest(request)),
    http.get(url('/admin/sms/settings'), ({ request }) => adminSmsRequest(request, 'settings')),
    http.put(url('/admin/sms/settings'), ({ request }) => adminSmsRequest(request, 'settings')),
    http.get(url('/admin/sms/settings/api-key'), ({ request }) =>
      adminSmsRequest(request, 'api-key'),
    ),
    http.post(url('/admin/sms/settings/check'), ({ request }) => adminSmsRequest(request, 'check')),
    http.get(url('/admin/sms/summary'), ({ request }) => adminSmsRequest(request, 'summary')),
    http.get(url('/admin/sms/logs'), ({ request }) => adminSmsRequest(request, 'logs')),
    http.post(url('/admin/sms/test'), ({ request }) => adminSmsRequest(request, 'test')),
    http.get(url('/admin/reports/:type'), ({ request, params }) =>
      adminReportRequest(request, String(params.type)),
    ),
    http.get(url('/admin/workers'), ({ request }) => adminWorkersRequest(request)),
    http.get(url('/admin/workers/:id'), ({ request, params }) =>
      adminWorkersRequest(request, String(params.id)),
    ),
    http.patch(url('/admin/workers/:id'), ({ request, params }) =>
      adminWorkersRequest(request, String(params.id)),
    ),
    http.get(url('/admin/users/:id'), ({ params }) => customerRequest(String(params.id))),
    http.patch(url('/admin/users/:id'), ({ request, params }) =>
      updateCustomerRequest(request, String(params.id)),
    ),
    http.get(url('/admin/staff'), () => staffRequest()),
    http.post(url('/admin/staff'), ({ request }) => createStaffRequest(request)),
    http.patch(url('/admin/staff/:id'), ({ request, params }) =>
      updateStaffRequest(request, String(params.id)),
    ),
    http.get(url('/admin/workers/:id/nid'), ({ request, params }) =>
      adminWorkersRequest(request, `${String(params.id)}/nid`),
    ),
    http.get(url('/admin/workers/:id/certificate'), ({ request, params }) =>
      adminWorkersRequest(request, `${String(params.id)}/certificate`),
    ),
    http.post(url('/admin/workers'), ({ request }) => createWorkerRequest(request)),
    http.delete(url('/admin/workers/:id/portfolio/:itemId'), ({ request, params }) =>
      adminWorkersRequest(request, `${String(params.id)}/portfolio/${String(params.itemId)}`),
    ),
    http.post(url('/admin/workers/:id/:action'), ({ request, params }) =>
      adminWorkersRequest(request, `${String(params.id)}/${String(params.action)}`),
    ),

    http.get(url('/admin/settlements'), ({ request }) =>
      adminMoneyRequest(request, '/admin/settlements'),
    ),
    http.post(url('/admin/settlements/:id/review'), ({ request, params }) =>
      adminMoneyRequest(request, `/admin/settlements/${String(params.id)}/review`),
    ),
    http.get(url('/admin/commissions'), ({ request }) =>
      adminMoneyRequest(request, '/admin/commissions'),
    ),
    http.get(url('/admin/settings/commission'), ({ request }) =>
      adminMoneyRequest(request, '/admin/settings/commission'),
    ),
    http.patch(url('/admin/settings/commission'), ({ request }) =>
      adminMoneyRequest(request, '/admin/settings/commission'),
    ),
    http.put(url('/admin/settings/payment-accounts'), ({ request }) =>
      adminMoneyRequest(request, '/admin/settings/payment-accounts'),
    ),
    http.post(url('/admin/commissions/:id/waive'), ({ request, params }) =>
      adminMoneyRequest(request, `/admin/commissions/${String(params.id)}/waive`),
    ),

    http.get(url('/me'), () => {
      const user = signedInUser();
      if (!user) return error(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
      return json(dataResponse(meResponseSchema), { data: user });
    }),
  ];
}
