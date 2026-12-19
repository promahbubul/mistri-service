/**
 * Fake booking data and rules for the MSW handlers (same as apps/mobile's mock-bookings.ts): POST/GET /bookings, GET /bookings/:id and the customer and
 * worker actions (POST /bookings/:id/<action>). The /admin/bookings routes are in
 * admin-bookings.ts. The seed below already has bookings in every status.
 * Rules come from src/contracts (canTransition, availableActions, canSeeContact), like the api.
 */
import {
  BOOKING_ACTIONS,
  PAYMENT_METHOD_LABELS,
  SCHEDULE_PROBLEM_MESSAGES,
  availableActions,
  bookingActionPath,
  bookingReasonBodySchema,
  bookingSchema,
  bookingStatusesForScope,
  bookingSummarySchema,
  canSeeContact,
  canTransition,
  adminCompleteBookingBodySchema,
  adminCreateBookingBodySchema,
  completeBookingBodySchema,
  confirmBookingBodySchema,
  createBookingBodySchema,
  dataResponse,
  errorResponseSchema,
  isUploadKeyOwnedBy,
  listBookingsQuerySchema,
  paginatedResponse,
  scheduleProblem,
  staffScheduleProblem,
  resolveBookingBodySchema,
  startBookingBodySchema,
  type Booking,
  type BookingAction,
  type BookingMedia,
  type BookingStatus,
  type ApiErrorCode,
  type BookingWorker,
  type CreateBookingData,
  type Role,
  type UploadPurpose,
} from '@/contracts';

import type { z } from 'zod';

import { MOCK_AREAS, MOCK_SKILLS, MOCK_WORKERS } from './catalog-data';
import { mockUploadUrl } from './uploads';

/** What the handler sends: status and a body already checked against the shared schema. */
export interface MockResult {
  status: number;
  body: unknown;
}

export const ok = <S extends z.ZodType>(schema: S, body: z.input<S>, status = 200): MockResult => ({
  status,
  body: schema.parse(body),
});

export const fail = (status: number, code: ApiErrorCode, message: string): MockResult =>
  ok(errorResponseSchema, { error: { code, message } }, status);

export function validationError(issues: z.core.$ZodIssue[]): MockResult {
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

export const badUploadKey = (field: (string | number)[], key: string): MockResult =>
  validationError([{ code: 'custom', path: field, message: 'সঠিক ফাইল নয়', input: key }]);

export function page<T>(items: readonly T[], query: { cursor?: string; limit: number }) {
  const start = query.cursor ? Number(query.cursor) : 0;
  const next = start + query.limit < items.length ? String(start + query.limit) : null;
  return { data: items.slice(start, start + query.limit), meta: { nextCursor: next } };
}

const fakeUuid = () => crypto.randomUUID();
export const uploadUrl = (key: string) =>
  mockUploadUrl(key) ?? `https://res.cloudinary.com/mock/${key}`;

export type StoredBooking = Omit<Booking, 'actions'>;

/** Who is asking. `workerId` is the worker profile id (bookings point at it, not the user). */
export interface BookingViewer {
  userId: string;
  role: Role;
  name: string | null;
  phone: string;
  workerId?: string;
}

export interface BookingPerson {
  id: string;
  name: string | null;
  phone: string;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Asia/Dhaka wall clock `daysAhead` days from now, at `hour`:`minute`, as UTC ISO. */
function dhakaAt(daysAhead: number, hour: number, minute = 0): string {
  const dhakaNow = new Date(Date.now() + 6 * HOUR);
  const at = Date.UTC(
    dhakaNow.getUTCFullYear(),
    dhakaNow.getUTCMonth(),
    dhakaNow.getUTCDate() + daysAhead,
    hour,
    minute,
  );
  return new Date(at - 6 * HOUR).toISOString();
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const skill = (id: number) => MOCK_SKILLS.find((s) => s.id === id) ?? MOCK_SKILLS[0]!;
const area = (id: number) => MOCK_AREAS.find((a) => a.id === id) ?? MOCK_AREAS[0]!;

let sequence = 107;
const nextBookingNo = () => {
  sequence += 1;
  return `B26-${String(sequence).padStart(6, '0')}`;
};

/** One booking for `customer`, walked through `steps` (each status at the given time). */
function seeded(
  n: number,
  customer: BookingPerson,
  fields: Partial<StoredBooking> & Pick<StoredBooking, 'skill' | 'area' | 'scheduledAt'>,
  steps: { to: BookingStatus; at: string; by: 'customer' | 'admin' | 'worker'; note?: string }[],
  worker: BookingWorker | null,
): StoredBooking {
  const createdAt = steps[0]?.at ?? ago(DAY);
  const people = {
    customer: { id: customer.id, name: customer.name, role: 'CUSTOMER' as const },
    worker: worker ? { id: worker.id, name: worker.name, role: 'WORKER' as const } : null,
    admin: { id: '0193b3c4-0000-7000-8000-000000000100', name: 'অ্যাডমিন', role: 'ADMIN' as const },
  };
  const at = (status: BookingStatus) => steps.find((step) => step.to === status)?.at ?? null;
  return {
    id: `0193b3c4-0000-7000-8000-0000000050${String(n).padStart(2, '0')}`,
    bookingNo: `B26-${String(n + 90).padStart(6, '0')}`,
    status: steps[steps.length - 1]?.to ?? 'PENDING',
    finalAmount: null,
    worker,
    createdAt,
    address: 'বাসা ১২, স্কুল রোড, ফুলবাড়িয়া',
    location: null,
    description: 'ঘরের ফ্যান ঘুরছে না, সুইচ বোর্ডেও সমস্যা আছে। দেখে ঠিক করে দিতে হবে।',
    customer: { id: customer.id, name: customer.name, phone: customer.phone },
    requestedWorker: null,
    media: [],
    timeline: steps.map((step, i) => ({
      fromStatus: i === 0 ? null : (steps[i - 1]?.to ?? null),
      toStatus: step.to,
      changedBy: people[step.by],
      note: step.note ?? null,
      createdAt: step.at,
    })),
    cancelledReason: null,
    assignedAt: at('ASSIGNED'),
    acceptedAt: at('ACCEPTED'),
    startedAt: at('IN_PROGRESS'),
    completedAt: at('COMPLETED'),
    confirmedAt: at('CONFIRMED'),
    cancelledAt: at('CANCELLED'),
    ...fields,
  };
}

/** Bookings of the fake customer (and a few of another customer) in every status. */
export function seedBookings(
  customer: BookingPerson,
  otherCustomer: BookingPerson,
  worker: BookingWorker,
  requestedWorker: BookingWorker,
): StoredBooking[] {
  sequence = 107;
  const electric = skill(1);
  const ac = skill(6);
  return [
    // Waiting for the admin: the customer asked for one worker, the other is busy at that time.
    seeded(
      17,
      otherCustomer,
      {
        skill: electric,
        area: area(4),
        scheduledAt: dhakaAt(1, 17),
        address: 'ফুলবাড়িয়া বাজার, দোকান নং ৭',
        description: 'দোকানের সাইনবোর্ডের লাইট জ্বলছে না।',
        requestedWorker: { ...requestedWorker, phone: null },
      },
      [{ to: 'PENDING', at: ago(HOUR), by: 'customer' }],
      null,
    ),
    seeded(
      16,
      customer,
      {
        skill: electric,
        area: area(3),
        scheduledAt: dhakaAt(4, 11),
        description: 'নতুন ঘরে তিনটা লাইট আর দুইটা ফ্যানের লাইন টানতে হবে।',
      },
      [
        { to: 'PENDING', at: ago(3 * HOUR), by: 'customer' },
        { to: 'ASSIGNED', at: ago(30 * 60 * 1000), by: 'admin' },
      ],
      worker,
    ),
    seeded(
      15,
      otherCustomer,
      {
        skill: ac,
        area: area(4),
        scheduledAt: dhakaAt(1, 16),
        address: 'ফুলবাড়িয়া বাজার, দোকান নং ৭',
        description: 'দোকানের এসি ঠান্ডা হচ্ছে না, গ্যাস লাগতে পারে।',
      },
      [
        { to: 'PENDING', at: ago(5 * HOUR), by: 'customer' },
        { to: 'ASSIGNED', at: ago(HOUR), by: 'admin' },
      ],
      worker,
    ),
    seeded(
      14,
      customer,
      {
        skill: electric,
        area: area(5),
        scheduledAt: dhakaAt(-1, 11),
        address: 'কালাদহ বাজারের পাশে, মসজিদের পেছনে',
        description: 'বাড়ির মেইন লাইনে বারবার ফিউজ কেটে যায়, পুরো ওয়্যারিং দেখতে হবে।',
        finalAmount: 150_000,
      },
      [
        { to: 'PENDING', at: ago(3 * DAY), by: 'customer' },
        { to: 'ASSIGNED', at: ago(2 * DAY), by: 'admin' },
        { to: 'ACCEPTED', at: ago(2 * DAY - HOUR), by: 'worker' },
        { to: 'IN_PROGRESS', at: ago(DAY + 3 * HOUR), by: 'worker' },
        { to: 'COMPLETED', at: ago(DAY), by: 'worker', note: 'নতুন সার্কিট ব্রেকার লাগানো হয়েছে।' },
      ],
      worker,
    ),
    seeded(
      13,
      customer,
      { skill: ac, area: area(2), scheduledAt: dhakaAt(0, 9), finalAmount: null },
      [
        { to: 'PENDING', at: ago(2 * DAY), by: 'customer' },
        { to: 'ASSIGNED', at: ago(DAY + 5 * HOUR), by: 'admin' },
        { to: 'ACCEPTED', at: ago(DAY + 4 * HOUR), by: 'worker' },
        { to: 'IN_PROGRESS', at: ago(HOUR), by: 'worker' },
      ],
      worker,
    ),
    seeded(
      12,
      customer,
      { skill: electric, area: area(3), scheduledAt: dhakaAt(2, 10) },
      [
        { to: 'PENDING', at: ago(DAY), by: 'customer' },
        { to: 'ASSIGNED', at: ago(10 * HOUR), by: 'admin' },
        { to: 'ACCEPTED', at: ago(9 * HOUR), by: 'worker' },
      ],
      worker,
    ),
    seeded(
      11,
      customer,
      {
        skill: skill(2),
        area: area(4),
        scheduledAt: dhakaAt(3, 15, 30),
        description: 'রান্নাঘরের পানির কল দিয়ে পানি পড়ে, পাইপও বদলাতে হতে পারে।',
      },
      [{ to: 'PENDING', at: ago(2 * HOUR), by: 'customer' }],
      null,
    ),
    seeded(
      10,
      customer,
      {
        skill: electric,
        area: area(2),
        scheduledAt: dhakaAt(-12, 10),
        finalAmount: 80_000,
      },
      [
        { to: 'PENDING', at: ago(14 * DAY), by: 'customer' },
        { to: 'ASSIGNED', at: ago(13 * DAY), by: 'admin' },
        { to: 'ACCEPTED', at: ago(13 * DAY), by: 'worker' },
        { to: 'IN_PROGRESS', at: ago(12 * DAY), by: 'worker' },
        { to: 'COMPLETED', at: ago(12 * DAY - 3 * HOUR), by: 'worker' },
        { to: 'CONFIRMED', at: ago(12 * DAY - 4 * HOUR), by: 'customer', note: 'পেমেন্ট: নগদ টাকা' },
      ],
      worker,
    ),
    seeded(
      9,
      customer,
      {
        skill: skill(5),
        area: area(6),
        scheduledAt: dhakaAt(-20, 9),
        cancelledReason: 'বাড়িতে মেহমান আসবে, পরে আবার বুক করব।',
      },
      [
        { to: 'PENDING', at: ago(22 * DAY), by: 'customer' },
        {
          to: 'CANCELLED',
          at: ago(21 * DAY),
          by: 'customer',
          note: 'বাড়িতে মেহমান আসবে, পরে আবার বুক করব।',
        },
      ],
      null,
    ),
    seeded(
      8,
      otherCustomer,
      {
        skill: electric,
        area: area(4),
        scheduledAt: dhakaAt(-4, 10),
        finalAmount: 120_000,
        description: 'ঘরের দুইটা লাইট আর একটা ফ্যান লাগাতে হবে।',
      },
      [
        { to: 'PENDING', at: ago(6 * DAY), by: 'customer' },
        { to: 'ASSIGNED', at: ago(5 * DAY), by: 'admin' },
        { to: 'ACCEPTED', at: ago(5 * DAY - HOUR), by: 'worker' },
        { to: 'IN_PROGRESS', at: ago(4 * DAY), by: 'worker' },
        { to: 'COMPLETED', at: ago(4 * DAY - 3 * HOUR), by: 'worker' },
        {
          to: 'DISPUTED',
          at: ago(3 * DAY),
          by: 'customer',
          note: 'একটা লাইট এখনো জ্বলছে না, অথচ পুরো বিল চেয়েছেন।',
        },
      ],
      worker,
    ),
  ];
}

// ── Reading ─────────────────────────────────────────────────────────────

function visibleTo(booking: StoredBooking, viewer: BookingViewer): boolean {
  if (viewer.role === 'ADMIN') return true;
  if (viewer.role === 'CUSTOMER') return booking.customer.id === viewer.userId;
  return booking.worker !== null && booking.worker.id === viewer.workerId;
}

/** What the viewer may see: phone numbers only where canSeeContact allows, plus `actions`. */
export function view(booking: StoredBooking, viewer: BookingViewer): Booking {
  const contact = canSeeContact(booking.status, viewer.role);
  return {
    ...booking,
    customer: { ...booking.customer, phone: contact ? booking.customer.phone : null },
    worker: booking.worker && {
      ...booking.worker,
      phone: contact ? booking.worker.phone : null,
    },
    requestedWorker: booking.requestedWorker && { ...booking.requestedWorker, phone: null },
    actions: availableActions(booking.status, viewer.role),
  };
}

export const NOT_FOUND = () => fail(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');
const BOOKING_PATH = /^\/bookings\/([0-9a-f-]{36})(?:\/([a-z]+))?$/;

// ── Writing ─────────────────────────────────────────────────────────────

function create(
  body: unknown,
  viewer: BookingViewer,
  store: StoredBooking[],
  onChange: BookingListener,
): MockResult {
  if (viewer.role !== 'CUSTOMER') return fail(403, 'FORBIDDEN', 'শুধু গ্রাহক বুক করতে পারেন');
  const parsed = createBookingBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const problem = scheduleProblem(parsed.data.scheduledAt, new Date());
  return insert(
    parsed.data,
    problem && SCHEDULE_PROBLEM_MESSAGES[problem],
    viewer,
    { id: viewer.userId, name: viewer.name, phone: viewer.phone },
    store,
    onChange,
  );
}

/** POST /admin/bookings: a booking taken by phone. `customers` are the active ones. */
export function createForCustomer(
  body: unknown,
  viewer: BookingViewer,
  customers: readonly BookingPerson[],
  store: StoredBooking[],
  onChange: BookingListener,
): MockResult {
  const parsed = adminCreateBookingBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { customerId, ...data } = parsed.data;
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) return fail(400, 'VALIDATION_ERROR', 'এই গ্রাহক পাওয়া যায়নি বা ব্লক আছেন');
  return insert(
    { ...data, mediaKeys: [] },
    staffScheduleProblem(data.scheduledAt, new Date()),
    viewer,
    customer,
    store,
    onChange,
  );
}

function insert(
  data: CreateBookingData,
  problem: string | null,
  viewer: BookingViewer,
  customer: BookingPerson,
  store: StoredBooking[],
  onChange: BookingListener,
): MockResult {
  if (problem) {
    return validationError([
      {
        code: 'custom',
        path: ['scheduledAt'],
        message: problem,
        input: data.scheduledAt,
      },
    ]);
  }
  const badKey = data.mediaKeys.findIndex(
    (key) => !isUploadKeyOwnedBy(key, 'BOOKING_REQUEST', viewer.userId),
  );
  if (badKey >= 0) return badUploadKey(['mediaKeys', badKey], data.mediaKeys[badKey] ?? '');
  const bookedSkill = MOCK_SKILLS.find((s) => s.id === data.skillId && s.isActive);
  const bookedArea = MOCK_AREAS.find((a) => a.id === data.areaId && a.isActive);
  if (!bookedSkill || !bookedArea) {
    return fail(400, 'VALIDATION_ERROR', 'কাজের বিভাগ বা এলাকা পাওয়া যায়নি');
  }
  const requested = data.requestedWorkerId
    ? MOCK_WORKERS.find((w) => w.id === data.requestedWorkerId)
    : undefined;
  if (data.requestedWorkerId && !requested?.skills.some((s) => s.id === data.skillId)) {
    return validationError([
      {
        code: 'custom',
        path: ['requestedWorkerId'],
        message: 'এই মিস্ত্রী এই কাজ করেন না',
        input: data.requestedWorkerId,
      },
    ]);
  }

  const now = new Date().toISOString();
  const booking: StoredBooking = {
    id: fakeUuid(),
    bookingNo: nextBookingNo(),
    status: 'PENDING',
    skill: bookedSkill,
    area: bookedArea,
    scheduledAt: data.scheduledAt,
    finalAmount: null,
    worker: null,
    createdAt: now,
    address: data.address,
    location: data.location ?? null,
    description: data.description,
    customer: { id: customer.id, name: customer.name, phone: customer.phone },
    requestedWorker: requested
      ? {
          id: requested.id,
          workerCode: requested.workerCode,
          name: requested.name,
          avatarUrl: requested.avatarUrl,
          phone: null,
        }
      : null,
    media: media(data.mediaKeys, 'REQUEST', now),
    timeline: [
      {
        fromStatus: null,
        toStatus: 'PENDING',
        changedBy: { id: viewer.userId, name: viewer.name, role: viewer.role },
        note: null,
        createdAt: now,
      },
    ],
    cancelledReason: null,
    assignedAt: null,
    acceptedAt: null,
    startedAt: null,
    completedAt: null,
    confirmedAt: null,
    cancelledAt: null,
  };
  store.unshift(booking);
  onChange(booking, null, null);
  return ok(dataResponse(bookingSchema), { data: view(booking, viewer) }, 201);
}

function media(keys: string[], kind: BookingMedia['kind'], createdAt: string): BookingMedia[] {
  return keys.map((key) => ({ id: fakeUuid(), kind, url: uploadUrl(key), createdAt }));
}

const PHOTO_PURPOSE: Partial<Record<BookingAction, UploadPurpose>> = {
  START: 'BOOKING_BEFORE',
  COMPLETE: 'BOOKING_AFTER',
};

/** What an action changes on the booking, or the error answer when the body is wrong. */
export type Applied = { changes: Partial<StoredBooking>; note: string | null } | MockResult;

/** Body checks and changes for one action. ASSIGN is in admin-bookings.ts. */
function applyAction(
  action: BookingAction,
  body: unknown,
  viewer: BookingViewer,
  booking: StoredBooking,
  now: string,
): Applied {
  const photosOwned = (keys: string[]): MockResult | null => {
    const purpose = PHOTO_PURPOSE[action];
    const bad = keys.findIndex(
      (key) => !purpose || !isUploadKeyOwnedBy(key, purpose, viewer.userId),
    );
    return bad >= 0 ? badUploadKey(['mediaKeys', bad], keys[bad] ?? '') : null;
  };
  switch (action) {
    case 'ACCEPT':
      return { changes: { acceptedAt: now }, note: null };
    case 'REJECT':
    case 'UNASSIGN':
    case 'DISPUTE':
    case 'CANCEL': {
      const parsed = bookingReasonBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      const reason = parsed.data.reason;
      if (action === 'REJECT') return { changes: { worker: null, assignedAt: null }, note: reason };
      if (action === 'UNASSIGN') {
        return { changes: { worker: null, assignedAt: null, acceptedAt: null }, note: reason };
      }
      if (action === 'CANCEL') {
        return { changes: { cancelledAt: now, cancelledReason: reason }, note: reason };
      }
      return { changes: {}, note: reason };
    }
    case 'START': {
      // The admin acting for the worker sends no photos.
      if (viewer.role !== 'WORKER') return { changes: { startedAt: now }, note: null };
      const parsed = startBookingBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      const bad = photosOwned(parsed.data.mediaKeys);
      if (bad) return bad;
      return {
        changes: {
          startedAt: now,
          media: [...booking.media, ...media(parsed.data.mediaKeys, 'BEFORE', now)],
        },
        note: null,
      };
    }
    case 'COMPLETE': {
      if (viewer.role !== 'WORKER') {
        const bill = adminCompleteBookingBodySchema.safeParse(body);
        if (!bill.success) return validationError(bill.error.issues);
        const { finalAmount, note } = bill.data;
        return { changes: { completedAt: now, finalAmount }, note: note ?? null };
      }
      const parsed = completeBookingBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      const bad = photosOwned(parsed.data.mediaKeys);
      if (bad) return bad;
      return {
        changes: {
          completedAt: now,
          finalAmount: parsed.data.finalAmount,
          media: [...booking.media, ...media(parsed.data.mediaKeys, 'AFTER', now)],
        },
        note: parsed.data.note ?? null,
      };
    }
    case 'CONFIRM': {
      const parsed = confirmBookingBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      return {
        changes: { confirmedAt: now },
        note: `পেমেন্ট: ${PAYMENT_METHOD_LABELS[parsed.data.paymentMethod]}`,
      };
    }
    case 'RESOLVE': {
      const parsed = resolveBookingBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error.issues);
      return { changes: { confirmedAt: now }, note: parsed.data.note };
    }
    default:
      return fail(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  }
}

/** Told after a booking is made (`action` null) or changed. `workerId`: who has or had the job. */
export type BookingListener = (
  booking: StoredBooking,
  action: BookingAction | null,
  workerId: string | null,
) => void;

export function act(
  action: BookingAction,
  body: unknown,
  viewer: BookingViewer,
  booking: StoredBooking,
  onChange: BookingListener,
  apply: typeof applyAction = applyAction,
): MockResult {
  const to = canTransition(booking.status, action, viewer.role);
  if (!to) {
    return fail(409, 'BOOKING_STATUS_CONFLICT', 'বুকিংয়ের অবস্থা বদলে গেছে। পাতাটা আবার দেখুন।');
  }
  const now = new Date().toISOString();
  const result = apply(action, body, viewer, booking, now);
  if ('status' in result) return result;
  const workerBefore = booking.worker?.id ?? null;
  Object.assign(booking, result.changes, {
    status: to,
    timeline: [
      ...booking.timeline,
      {
        fromStatus: booking.status,
        toStatus: to,
        changedBy: { id: viewer.userId, name: viewer.name, role: viewer.role },
        note: result.note,
        createdAt: now,
      },
    ],
  });
  onChange(booking, action, booking.worker?.id ?? workerBefore);
  // The worker cannot see it any more, so the api answers with nothing.
  if (action === 'REJECT') return { status: 204, body: null };
  return ok(dataResponse(bookingSchema), { data: view(booking, viewer) });
}

// ── Routes ──────────────────────────────────────────────────────────────

/** null when the path is not a booking route. */
export function bookingRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  viewer: BookingViewer,
  store: StoredBooking[],
  onChange: BookingListener,
): MockResult | null {
  if (path === '/bookings') {
    if (method === 'POST') return create(body, viewer, store, onChange);
    if (method !== 'GET') return null;
    const parsed = listBookingsQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { scope, status } = parsed.data;
    const statuses = scope ? bookingStatusesForScope(scope) : null;
    const mine = store
      .filter(
        (b) =>
          visibleTo(b, viewer) &&
          (statuses === null || statuses.includes(b.status)) &&
          (status === undefined || b.status === status),
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((b) => bookingSummarySchema.parse(view(b, viewer)));
    return ok(paginatedResponse(bookingSummarySchema), page(mine, parsed.data));
  }

  const match = BOOKING_PATH.exec(path);
  if (!match) return null;
  const booking = store.find((b) => b.id === match[1]);
  if (!booking || !visibleTo(booking, viewer)) return NOT_FOUND();
  if (!match[2])
    return method === 'GET'
      ? ok(dataResponse(bookingSchema), { data: view(booking, viewer) })
      : null;

  const action = BOOKING_ACTIONS.find((a) => a.toLowerCase() === match[2]);
  // ASSIGN, UNASSIGN and RESOLVE live under /admin/bookings, not here.
  if (method !== 'POST' || !action || bookingActionPath(action, booking.id) !== path) return null;
  return act(action, body, viewer, booking, onChange);
}
