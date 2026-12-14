/**
 * Fake complaints for the mock API: GET and POST /complaints, the caller's own. A disputed booking
 * brings its own complaint. Rules come from src/contracts, like the api; nobody answers here.
 */
import {
  COMPLAINT_ERROR_MESSAGES,
  OPEN_COMPLAINT_STATUSES,
  complaintSchema,
  createComplaintBodySchema,
  dataResponse,
  listComplaintsQuerySchema,
  paginatedResponse,
  type Complaint,
} from '@/contracts';

import type { StoredBooking } from './mock-bookings';
import {
  fail,
  fakeUuid,
  ok,
  page,
  validationError,
  type MockPerson,
  type MockResult,
} from './mock-http';

export interface StoredComplaint extends Complaint {
  /** Made by a booking's DISPUTE; closes together with the dispute. */
  fromDispute: boolean;
}

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const complaintId = (n: number) =>
  `0193b3c4-0000-7000-8000-0000000070${String(n).padStart(2, '0')}`;

const partyOf = ({ user }: MockPerson) => ({
  id: user.id,
  name: user.name,
  role: user.role,
});

/** One complaint in every status, between the mock customer (…101) and worker (…102). */
export function seedComplaints(
  accounts: readonly MockPerson[],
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
  const open = { resolution: null, resolvedAt: null, fromDispute: false };
  const closed = { fromDispute: false };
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
  accounts: readonly MockPerson[],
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
        id: fakeUuid(),
        booking: { id: booking.id, bookingNo: booking.bookingNo },
        raisedBy: partyOf(customer),
        against: worker ? partyOf(worker) : null,
        description: last.note ?? '',
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        createdAt: last.createdAt,
        updatedAt: last.createdAt,
        fromDispute: true,
      });
    } else if (booking.status !== 'DISPUTED' && open) {
      open.status = 'RESOLVED';
      open.resolution = last.note;
      open.resolvedAt = last.createdAt;
      open.updatedAt = last.createdAt;
    }
  }
}

const newest = (a: StoredComplaint, b: StoredComplaint) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** GET and POST /complaints of a customer or worker. */
export function complaintRoute(
  method: string,
  body: unknown,
  query: Record<string, unknown>,
  account: MockPerson,
  store: StoredComplaint[],
  bookings: readonly StoredBooking[],
  accounts: readonly MockPerson[],
): MockResult {
  const { user, worker } = account;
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
    id: fakeUuid(),
    booking: booking ? { id: booking.id, bookingNo: booking.bookingNo } : null,
    raisedBy: partyOf(account),
    against: against ? partyOf(against) : null,
    description,
    status: 'OPEN',
    resolution: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
    fromDispute: false,
  };
  store.push(complaint);
  return ok(dataResponse(complaintSchema), { data: complaint }, 201);
}
