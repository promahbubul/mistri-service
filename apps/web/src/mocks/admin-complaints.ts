/**
 * Fake complaint routes for the MSW handlers: GET and POST /complaints (the caller's own), GET
 * /admin/complaints and PATCH /admin/complaints/:id. A disputed booking brings its own complaint.
 * Rules come from src/contracts, like the api.
 */
import {
  COMPLAINT_ERROR_MESSAGES,
  OPEN_COMPLAINT_STATUSES,
  adminComplaintSchema,
  adminListComplaintsQuerySchema,
  canChangeComplaintStatus,
  canCloseComplaint,
  complaintSchema,
  createComplaintBodySchema,
  dataResponse,
  listComplaintsQuerySchema,
  paginatedResponse,
  updateComplaintBodySchema,
  type AdminComplaint,
} from '@/contracts';

import type { WorkerAccount } from './admin-workers';
import { fail, ok, page, validationError, type MockResult, type StoredBooking } from './bookings';

export interface StoredComplaint extends AdminComplaint {
  /** Made by a booking's DISPUTE; closes together with the dispute. */
  fromDispute: boolean;
}

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const complaintId = (n: number) =>
  `0193b3c4-0000-7000-8000-0000000070${String(n).padStart(2, '0')}`;

const partyOf = ({ user }: WorkerAccount) => ({
  id: user.id,
  name: user.name,
  role: user.role,
  phone: user.phone,
});

/** One complaint in every status, between the mock customer (…101) and worker (…102). */
export function seedComplaints(
  accounts: readonly WorkerAccount[],
  bookings: readonly StoredBooking[],
): StoredComplaint[] {
  const person = (n: number) => {
    const account = accounts.find((a) => a.user.phone === `+8801300000${n}`);
    if (!account) throw new Error(`No mock user ${n}`);
    return partyOf(account);
  };
  const bookingOf = (status: StoredBooking['status']) => {
    const booking = bookings.find((b) => b.status === status && b.customer.id === person(101).id);
    return booking ? { id: booking.id, bookingNo: booking.bookingNo } : null;
  };
  const open = { resolution: null, resolvedAt: null, resolvedBy: null, fromDispute: false };
  const { id, name } = person(100);
  const closed = { resolvedBy: { id, name }, fromDispute: false };
  return [
    {
      ...open,
      id: complaintId(1),
      booking: null,
      raisedBy: person(102),
      against: null,
      description: 'গত সপ্তাহের কমিশন দুইবার কেটেছে মনে হচ্ছে। হিসাবটা একটু দেখবেন?',
      status: 'OPEN',
      createdAt: ago(5),
      updatedAt: ago(5),
    },
    {
      ...open,
      id: complaintId(2),
      booking: bookingOf('IN_PROGRESS'),
      raisedBy: person(101),
      against: person(102),
      description: 'মিস্ত্রী দুই ঘণ্টা দেরিতে এসেছেন, ফোনও ধরেননি।',
      status: 'IN_REVIEW',
      createdAt: ago(30),
      updatedAt: ago(20),
    },
    {
      ...closed,
      id: complaintId(3),
      booking: bookingOf('CONFIRMED'),
      raisedBy: person(101),
      against: person(102),
      description: 'কাজের পরে ঘর পরিষ্কার করে দেননি।',
      status: 'RESOLVED',
      resolution: 'মিস্ত্রী ক্ষমা চেয়েছেন, পরের কাজে খেয়াল রাখবেন।',
      resolvedAt: ago(24 * 9),
      createdAt: ago(24 * 11),
      updatedAt: ago(24 * 9),
    },
    {
      ...closed,
      id: complaintId(4),
      booking: bookingOf('CONFIRMED'),
      raisedBy: person(102),
      against: person(101),
      description: 'গ্রাহক পুরো টাকা দেননি বলে মনে হচ্ছে।',
      status: 'REJECTED',
      resolution: 'গ্রাহক পুরো টাকা দিয়েছেন, রসিদ মিলেছে।',
      resolvedAt: ago(24 * 10),
      createdAt: ago(24 * 11.5),
      updatedAt: ago(24 * 10),
    },
  ];
}

/** The api does this inside DISPUTE, RESOLVE and CANCEL; here the store catches up when read. */
export function followDisputes(
  store: StoredComplaint[],
  bookings: readonly StoredBooking[],
  accounts: readonly WorkerAccount[],
): void {
  for (const booking of bookings) {
    const last = booking.timeline.at(-1);
    if (!last) continue;
    const open = store.find(
      (c) =>
        c.fromDispute && c.booking?.id === booking.id && OPEN_COMPLAINT_STATUSES.includes(c.status),
    );
    if (booking.status === 'DISPUTED' && !open) {
      const customer = accounts.find((a) => a.user.id === booking.customer.id);
      const worker = accounts.find((a) => a.worker && a.worker.id === booking.worker?.id);
      if (!customer) continue;
      store.push({
        id: crypto.randomUUID(),
        booking: { id: booking.id, bookingNo: booking.bookingNo },
        raisedBy: partyOf(customer),
        against: worker ? partyOf(worker) : null,
        description: last.note ?? '',
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        resolvedBy: null,
        createdAt: last.createdAt,
        updatedAt: last.createdAt,
        fromDispute: true,
      });
    } else if (booking.status !== 'DISPUTED' && open) {
      open.status = 'RESOLVED';
      open.resolution = last.note;
      open.resolvedAt = last.createdAt;
      open.updatedAt = last.createdAt;
      open.resolvedBy = last.changedBy && { id: last.changedBy.id, name: last.changedBy.name };
    }
  }
}

function list(store: readonly StoredComplaint[], query: unknown): MockResult {
  const parsed = adminListComplaintsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { status, bookingId, userId, from, to, q } = parsed.data;
  const people = (c: StoredComplaint) =>
    [c.raisedBy, c.against].flatMap((person) => (person ? [person.name ?? '', person.phone] : []));
  const rows = store
    .filter((c) => {
      const at = Date.parse(c.createdAt);
      return (
        (!status || c.status === status) &&
        (!bookingId || c.booking?.id === bookingId) &&
        (!q ||
          c.booking?.bookingNo.includes(q.toUpperCase()) ||
          people(c).some((text) => text.includes(q))) &&
        (!userId || c.raisedBy.id === userId || c.against?.id === userId) &&
        (!from || at >= Date.parse(from)) &&
        (!to || at < Date.parse(to))
      );
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((c) => adminComplaintSchema.parse(c));
  return ok(paginatedResponse(adminComplaintSchema), page(rows, parsed.data));
}

function update(
  complaint: StoredComplaint,
  body: unknown,
  bookings: readonly StoredBooking[],
  admin: { id: string; name: string | null },
): MockResult {
  const parsed = updateComplaintBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { status, resolution } = parsed.data;
  const closes = status !== 'IN_REVIEW';
  const booking = bookings.find((b) => b.id === complaint.booking?.id);
  if (
    !canChangeComplaintStatus(complaint.status, status) ||
    (closes && !canCloseComplaint(booking?.status ?? null))
  ) {
    return fail(
      409,
      'COMPLAINT_STATUS_CONFLICT',
      COMPLAINT_ERROR_MESSAGES.COMPLAINT_STATUS_CONFLICT,
    );
  }
  const now = new Date().toISOString();
  complaint.status = status;
  complaint.updatedAt = now;
  if (closes) {
    complaint.resolution = resolution ?? null;
    complaint.resolvedAt = now;
    complaint.resolvedBy = admin;
  }
  return ok(dataResponse(adminComplaintSchema), { data: adminComplaintSchema.parse(complaint) });
}

const newest = (a: StoredComplaint, b: StoredComplaint) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** GET and POST /complaints of a customer or worker. */
export function complaintRoute(
  method: string,
  body: unknown,
  query: Record<string, unknown>,
  account: WorkerAccount,
  store: StoredComplaint[],
  bookings: readonly StoredBooking[],
  accounts: readonly WorkerAccount[],
): MockResult {
  const { user, worker } = account;
  if (user.role === 'ADMIN') return fail(403, 'FORBIDDEN', 'অ্যাডমিন অভিযোগ জমা দিতে পারেন না');
  followDisputes(store, bookings, accounts);
  const mine = store.filter((c) => c.raisedBy.id === user.id);
  if (method === 'GET') {
    const parsed = listComplaintsQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { status } = parsed.data;
    const rows = mine.filter((c) => !status || c.status === status).sort(newest);
    return ok(paginatedResponse(complaintSchema), page(rows, parsed.data));
  }

  const parsed = createComplaintBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { bookingId, description } = parsed.data;
  const booking = bookings.find(
    (b) =>
      b.id === bookingId && (b.customer.id === user.id || (worker && b.worker?.id === worker.id)),
  );
  if (bookingId && !booking) return fail(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');
  if (
    booking &&
    mine.some((c) => c.booking?.id === booking.id && OPEN_COMPLAINT_STATUSES.includes(c.status))
  ) {
    return fail(409, 'COMPLAINT_ALREADY_OPEN', COMPLAINT_ERROR_MESSAGES.COMPLAINT_ALREADY_OPEN);
  }
  const against = accounts.find((a) =>
    user.role === 'WORKER'
      ? a.user.id === booking?.customer.id
      : a.worker && a.worker.id === booking?.worker?.id,
  );
  const now = new Date().toISOString();
  const complaint: StoredComplaint = {
    id: crypto.randomUUID(),
    booking: booking ? { id: booking.id, bookingNo: booking.bookingNo } : null,
    raisedBy: partyOf(account),
    against: against ? partyOf(against) : null,
    description,
    status: 'OPEN',
    resolution: null,
    resolvedAt: null,
    resolvedBy: null,
    createdAt: now,
    updatedAt: now,
    fromDispute: false,
  };
  store.push(complaint);
  return ok(dataResponse(complaintSchema), { data: complaint }, 201);
}

/** `id` is what follows /admin/complaints. Null when it is not a route. */
export function adminComplaintRoute(
  method: string,
  id: string,
  body: unknown,
  query: Record<string, unknown>,
  admin: { id: string; name: string | null },
  store: StoredComplaint[],
  bookings: readonly StoredBooking[],
  accounts: readonly WorkerAccount[],
): MockResult | null {
  followDisputes(store, bookings, accounts);
  if (!id) return method === 'GET' ? list(store, query) : null;
  const complaint = store.find((c) => c.id === id);
  if (!complaint) return fail(404, 'NOT_FOUND', 'অভিযোগ পাওয়া যায়নি');
  if (method === 'GET') {
    return ok(dataResponse(adminComplaintSchema), { data: adminComplaintSchema.parse(complaint) });
  }
  return update(complaint, body, bookings, admin);
}
