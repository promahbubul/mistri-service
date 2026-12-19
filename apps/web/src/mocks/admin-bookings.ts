/**
 * Fake admin booking routes for the MSW handlers: every booking, the workers who could take one,
 * and ASSIGN / UNASSIGN / RESOLVE. One booking, CONFIRM and CANCEL are under /bookings
 * (bookings.ts), for the admin too.
 */
import {
  adminListBookingsQuerySchema,
  areaWithDescendants,
  assignBookingBodySchema,
  assignCandidateSchema,
  assignCandidatesQuerySchema,
  bookingActionPath,
  bookingSummarySchema,
  dataResponse,
  errorResponseSchema,
  paginatedResponse,
  schedulesClash,
  type AssignCandidate,
  type BookingStatus,
} from '@/contracts';
import { z } from 'zod';

import type { WorkerAccount } from './admin-workers';
import {
  act,
  fail,
  NOT_FOUND,
  ok,
  page,
  validationError,
  view,
  type Applied,
  type BookingListener,
  type BookingViewer,
  type MockResult,
  type StoredBooking,
} from './bookings';
import { MOCK_AREAS, MOCK_WORKERS } from './catalog-data';

const BUSY_STATUSES: readonly BookingStatus[] = ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'];

function list(query: unknown, viewer: BookingViewer, store: readonly StoredBooking[]): MockResult {
  const parsed = adminListBookingsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { status, skill, area, workerId, customerId, from, to, q } = parsed.data;
  const areaIds = area === undefined ? null : areaWithDescendants(MOCK_AREAS, area);
  const rows = store
    .filter((b) => {
      const at = Date.parse(b.scheduledAt);
      return (
        (!status || b.status === status) &&
        (skill === undefined || b.skill.id === skill) &&
        (!areaIds || areaIds.includes(b.area.id)) &&
        (!workerId || b.worker?.id === workerId) &&
        (!customerId || b.customer.id === customerId) &&
        (!from || at >= Date.parse(from)) &&
        (!to || at < Date.parse(to)) &&
        (!q || b.bookingNo.includes(q.toUpperCase()) || Boolean(b.customer.phone?.includes(q)))
      );
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((b) => bookingSummarySchema.parse(view(b, viewer)));
  return ok(paginatedResponse(bookingSummarySchema), page(rows, parsed.data));
}

/** Areas that cover `areaId`: itself, those inside it and those it lies in. */
function coveringAreas(areaId: number): Set<number> {
  const ids = new Set(areaWithDescendants(MOCK_AREAS, areaId));
  const parentOf = new Map(MOCK_AREAS.map((area) => [area.id, area.parentId]));
  for (let id = parentOf.get(areaId); id != null && !ids.has(id); id = parentOf.get(id)) {
    ids.add(id);
  }
  return ids;
}

/** Approved workers with the booking's skill, best choice first. */
function candidatesFor(
  booking: StoredBooking,
  store: readonly StoredBooking[],
  accounts: readonly WorkerAccount[],
): AssignCandidate[] {
  const approved = accounts.flatMap(({ user, worker }) =>
    worker?.status === 'APPROVED' ? [{ ...worker, phone: user.phone }] : [],
  );
  // The workers of the public search have no account here; they get a made-up phone number. The
  // first one lends its code to a mock account, so it is left out.
  const others = MOCK_WORKERS.filter(
    (worker) => !accounts.some((a) => a.worker?.workerCode === worker.workerCode),
  ).map((worker) => ({ ...worker, phone: `+8801300000${worker.workerCode.slice(-3)}` }));
  const covering = coveringAreas(booking.area.id);
  const requested = booking.requestedWorker;
  const rank = (c: AssignCandidate) => [
    c.isRequested ? 0 : 1,
    c.inArea ? 0 : 1,
    c.clashingBookingNos.length === 0 ? 0 : 1,
    c.availability === 'ONLINE' ? 0 : 1,
    -c.avgRating,
  ];
  return [...approved, ...others]
    .filter((worker) => worker.skills.some((skill) => skill.id === booking.skill.id))
    .map((worker) =>
      assignCandidateSchema.parse({
        ...worker,
        isRequested:
          requested !== null &&
          (worker.id === requested.id || worker.workerCode === requested.workerCode),
        inArea: worker.areas.some((area) => covering.has(area.id)),
        clashingBookingNos: store
          .filter(
            (other) =>
              other.id !== booking.id &&
              other.worker?.id === worker.id &&
              BUSY_STATUSES.includes(other.status) &&
              schedulesClash(other.scheduledAt, booking.scheduledAt),
          )
          .map((other) => other.bookingNo),
      }),
    )
    .sort((a, b) => {
      const [left, right] = [rank(a), rank(b)];
      const diff = left.map((value, i) => value - (right[i] ?? 0)).find((value) => value !== 0);
      return diff ?? a.id.localeCompare(b.id);
    });
}

function assign(body: unknown, now: string, candidates: readonly AssignCandidate[]): Applied {
  const parsed = assignBookingBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const worker = candidates.find((c) => c.id === parsed.data.workerId);
  if (!worker) {
    return validationError([
      {
        code: 'custom',
        path: ['workerId'],
        message: 'এই মিস্ত্রীকে এই কাজ দেওয়া যাবে না',
        input: parsed.data.workerId,
      },
    ]);
  }
  if (worker.clashingBookingNos.length > 0) {
    return ok(
      errorResponseSchema,
      {
        error: {
          code: 'WORKER_SCHEDULE_CLASH',
          message: 'এই সময়ে মিস্ত্রীর আরেকটা কাজ আছে',
          details: worker.clashingBookingNos.map((message) => ({ path: 'workerId', message })),
        },
      },
      409,
    );
  }
  const { id, workerCode, name, avatarUrl, phone } = worker;
  return {
    changes: {
      worker: { id, workerCode, name, avatarUrl, phone },
      assignedAt: now,
      acceptedAt: null,
    },
    note: parsed.data.note ?? null,
  };
}

/** `path` is what follows /admin/bookings. Null when it is not a route. */
export function adminBookingRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  viewer: BookingViewer,
  store: StoredBooking[],
  accounts: readonly WorkerAccount[],
  onChange: BookingListener,
): MockResult | null {
  const [id, tail] = path.split('/').filter(Boolean);
  if (!id) return method === 'GET' ? list(query, viewer, store) : null;
  const booking = store.find((b) => b.id === id);
  if (!booking) return NOT_FOUND();
  const candidates = () => candidatesFor(booking, store, accounts);

  if (method === 'GET' && tail === 'candidates') {
    const parsed = assignCandidatesQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { includeOtherAreas } = parsed.data;
    return ok(dataResponse(z.array(assignCandidateSchema)), {
      data: candidates().filter((c) => includeOtherAreas || c.inArea || c.isRequested),
    });
  }
  const action = (['ASSIGN', 'UNASSIGN', 'RESOLVE'] as const).find(
    (name) => bookingActionPath(name, id) === `/admin/bookings/${id}/${tail}`,
  );
  if (method !== 'POST') return null;
  if (!action) return fail(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  if (action === 'ASSIGN') {
    return act(action, body, viewer, booking, onChange, (_action, data, _viewer, _booking, now) =>
      assign(data, now, candidates()),
    );
  }
  return act(action, body, viewer, booking, onChange);
}
