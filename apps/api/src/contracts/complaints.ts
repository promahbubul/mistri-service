/**
 * Complaint contract (Phase G, M13b). Decisions E1–E3.
 *
 * A complaint is filed by a CUSTOMER or WORKER, optionally about one of their bookings; an admin
 * moves it OPEN → IN_REVIEW → RESOLVED / REJECTED. A booking DISPUTE (customer) also creates a
 * complaint, so the admin sees every problem on one page (E1).
 *
 * NOT checked here (apps/api must do it in the service):
 * - POST /complaints: ADMIN gets 403. With `bookingId` the booking must be the caller's (customer)
 *   or assigned to the caller (worker), else 404 BOOKING_NOT_FOUND. `againstUserId` = the other
 *   party of the booking (`complaintAgainstRole`), null when there is none or no booking.
 *   One OPEN or IN_REVIEW complaint per user per booking, else 409 COMPLAINT_ALREADY_OPEN.
 *   Notify ADMINS with COMPLAINT_RECEIVED.
 * - DISPUTE (booking action): in the same transaction create a complaint (raisedBy = customer,
 *   against = assigned worker, description = the dispute reason). RESOLVE, or CANCEL of a
 *   DISPUTED booking, sets that complaint RESOLVED with the note/reason as `resolution`.
 * - PATCH /admin/complaints/:id: lock the row, `canChangeComplaintStatus()` else
 *   409 COMPLAINT_STATUS_CONFLICT. While the booking is DISPUTED the complaint closes only through
 *   RESOLVE/CANCEL (`canCloseComplaint`), else 409 COMPLAINT_STATUS_CONFLICT. Set resolvedById
 *   and resolvedAt on RESOLVED/REJECTED, write `audit_logs` COMPLAINT_STATUS_CHANGED, notify the
 *   raiser with COMPLAINT_RESOLVED.
 * - a user lists only complaints they raised; names only, never phone numbers outside the admin
 */
import { z } from 'zod';

import { bookingNoSchema } from './bookings.ts';
import { idSchema, paginationQuerySchema, type ApiErrorCode } from './common.ts';
import {
  complaintStatusSchema,
  roleSchema,
  type BookingStatus,
  type ComplaintStatus,
  type Role,
} from './enums.ts';

export const COMPLAINT_DESCRIPTION_MIN_LENGTH = 10;
export const COMPLAINT_DESCRIPTION_MAX_LENGTH = 2000;
export const COMPLAINT_RESOLUTION_MAX_LENGTH = 2000;

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── Rules ───────────────────────────────────────────────────────────────

/** Who may file a complaint (decision E2). */
export const COMPLAINT_RAISER_ROLES = ['CUSTOMER', 'WORKER'] as const satisfies readonly Role[];

export function canRaiseComplaint(role: Role): boolean {
  return (COMPLAINT_RAISER_ROLES as readonly Role[]).includes(role);
}

/** A booking complaint is against the other party: customer → worker, worker → customer. */
export function complaintAgainstRole(raiserRole: Role): 'CUSTOMER' | 'WORKER' | null {
  if (raiserRole === 'CUSTOMER') return 'WORKER';
  if (raiserRole === 'WORKER') return 'CUSTOMER';
  return null;
}

/** Allowed status changes (decision E3). RESOLVED and REJECTED are final. */
export const COMPLAINT_TRANSITIONS: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  OPEN: ['IN_REVIEW', 'RESOLVED', 'REJECTED'],
  IN_REVIEW: ['RESOLVED', 'REJECTED'],
  RESOLVED: [],
  REJECTED: [],
};

export const OPEN_COMPLAINT_STATUSES: readonly ComplaintStatus[] = ['OPEN', 'IN_REVIEW'];
export const CLOSED_COMPLAINT_STATUSES: readonly ComplaintStatus[] = ['RESOLVED', 'REJECTED'];

export function canChangeComplaintStatus(from: ComplaintStatus, to: ComplaintStatus): boolean {
  return COMPLAINT_TRANSITIONS[from].includes(to);
}

/**
 * A complaint about a DISPUTED booking is closed by resolving or cancelling the booking,
 * never directly, so the booking cannot stay stuck in DISPUTED (decision E1).
 */
export function canCloseComplaint(bookingStatus: BookingStatus | null): boolean {
  return bookingStatus !== 'DISPUTED';
}

// ── POST /complaints (customer or worker) ───────────────────────────────

export const createComplaintBodySchema = z
  .object({
    bookingId: idSchema.optional().meta({ description: 'Leave out for a general complaint.' }),
    description: z
      .string()
      .trim()
      .min(COMPLAINT_DESCRIPTION_MIN_LENGTH, 'কী সমস্যা হয়েছে, একটু বিস্তারিত লিখুন')
      .max(COMPLAINT_DESCRIPTION_MAX_LENGTH, 'বিবরণ অনেক লম্বা'),
  })
  .meta({ id: 'CreateComplaintBody' });
export type CreateComplaintBody = z.infer<typeof createComplaintBodySchema>;

// ── PATCH /admin/complaints/:id ─────────────────────────────────────────

export const updateComplaintBodySchema = z
  .object({
    status: z.enum(['IN_REVIEW', 'RESOLVED', 'REJECTED']),
    resolution: z
      .string()
      .trim()
      .max(COMPLAINT_RESOLUTION_MAX_LENGTH, 'সিদ্ধান্ত অনেক লম্বা')
      .optional()
      .meta({ description: 'Required for RESOLVED and REJECTED; shown to the raiser.' }),
  })
  .refine((body) => body.status === 'IN_REVIEW' || (body.resolution ?? '') !== '', {
    path: ['resolution'],
    message: 'সিদ্ধান্ত লিখুন',
  })
  .meta({ id: 'UpdateComplaintBody' });
export type UpdateComplaintBody = z.infer<typeof updateComplaintBodySchema>;

// ── Responses ───────────────────────────────────────────────────────────

const complaintPartySchema = z.object({
  id: idSchema,
  name: z.string().nullable(),
  role: roleSchema,
});

export const complaintSchema = z
  .object({
    id: idSchema,
    booking: z.object({ id: idSchema, bookingNo: bookingNoSchema }).nullable(),
    raisedBy: complaintPartySchema,
    against: complaintPartySchema.nullable(),
    description: z.string(),
    status: complaintStatusSchema,
    resolution: z.string().nullable(),
    resolvedAt: timestampSchema.nullable(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .meta({ id: 'Complaint' });
export type Complaint = z.infer<typeof complaintSchema>;

/** Admin view: phone numbers so the office can call both sides. */
export const adminComplaintSchema = complaintSchema
  .extend({
    raisedBy: complaintPartySchema.extend({ phone: z.string() }),
    against: complaintPartySchema.extend({ phone: z.string() }).nullable(),
    resolvedBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
  })
  .meta({ id: 'AdminComplaint' });
export type AdminComplaint = z.infer<typeof adminComplaintSchema>;

// ── GET /complaints (own), GET /admin/complaints ────────────────────────

export const listComplaintsQuerySchema = paginationQuerySchema
  .extend({ status: complaintStatusSchema.optional() })
  .meta({ id: 'ListComplaintsQuery' });
export type ListComplaintsQuery = z.output<typeof listComplaintsQuerySchema>;

export const adminListComplaintsQuerySchema = paginationQuerySchema
  .extend({
    status: complaintStatusSchema.optional(),
    bookingId: idSchema.optional(),
    userId: idSchema.optional().meta({ description: 'Raised by OR against this user.' }),
    from: timestampSchema.optional().meta({ description: 'createdAt ≥ from' }),
    to: timestampSchema.optional().meta({ description: 'createdAt < to' }),
    q: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .optional()
      .meta({ description: 'Booking number, or the name or phone of either side.' }),
  })
  .refine((query) => !query.from || !query.to || Date.parse(query.from) < Date.parse(query.to), {
    path: ['to'],
    message: 'শেষের তারিখ শুরুর পরে হতে হবে',
  })
  .meta({ id: 'AdminListComplaintsQuery' });
export type AdminListComplaintsQuery = z.output<typeof adminListComplaintsQuerySchema>;

// ── Messages ────────────────────────────────────────────────────────────

/** Bangla `error.message` for the complaint error codes. */
export const COMPLAINT_ERROR_MESSAGES = {
  COMPLAINT_ALREADY_OPEN: 'এই বুকিংয়ে আপনার একটা অভিযোগ আগেই খোলা আছে',
  COMPLAINT_STATUS_CONFLICT: 'এই অভিযোগের অবস্থা এখন এভাবে বদলানো যাবে না',
} as const satisfies Partial<Record<ApiErrorCode, string>>;
