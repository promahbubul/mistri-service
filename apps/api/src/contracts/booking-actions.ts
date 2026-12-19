/**
 * Booking action bodies (Phase E, M11 part 2): POST /bookings/:id/<action>, plus the admin's
 * list of workers to assign. Which action is allowed when is in booking-transitions.ts.
 *
 * NOT checked here (apps/api must do it in the service, inside the transaction):
 * - canTransition(status, action, role), else BOOKING_STATUS_CONFLICT (409)
 * - ASSIGN: the worker is APPROVED, has the booking's skill, and has no clash
 *   (`schedulesClash` against their ASSIGNED/ACCEPTED/IN_PROGRESS bookings, row lock) →
 *   WORKER_SCHEDULE_CLASH
 * - START/COMPLETE: every mediaKey is a BOOKING_BEFORE/BOOKING_AFTER upload of the worker
 * - CONFIRM: writes payments (method, amount = finalAmount) and the commission (Phase F)
 * - every action writes booking_status_logs with the reason or note; admin actions audit_logs
 */
import { z } from 'zod';

import { BOOKING_ACTIONS, type BookingAction } from './booking-transitions.ts';
import { BOOKING_MAX_FINAL_AMOUNT, BOOKING_MAX_PHOTOS } from './bookings.ts';
import { idSchema, poishaSchema } from './common.ts';
import { customerPaymentMethodSchema } from './payments.ts';
import { uploadKeySchema } from './uploads.ts';
import { workerCardSchema } from './workers.ts';

/**
 * How long a job is assumed to take when checking clashes. Two bookings for one worker clash
 * when their start times are closer than this.
 */
export const BOOKING_CLASH_WINDOW_MINUTES = 180;
export const BOOKING_REASON_MAX_LENGTH = 255;

/** True when two jobs of one worker are too close together (see BOOKING_CLASH_WINDOW_MINUTES). */
export function schedulesClash(a: Date | string, b: Date | string): boolean {
  const gap = Math.abs(new Date(a).getTime() - new Date(b).getTime());
  return gap < BOOKING_CLASH_WINDOW_MINUTES * 60_000;
}

const reason = z
  .string()
  .trim()
  .min(1, 'কারণ লিখুন')
  .max(BOOKING_REASON_MAX_LENGTH, `কারণ ${BOOKING_REASON_MAX_LENGTH} অক্ষরের মধ্যে লিখুন`);

const optionalNote = z
  .string()
  .trim()
  .max(BOOKING_REASON_MAX_LENGTH)
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const photos = (minMessage: string) =>
  z
    .array(uploadKeySchema)
    .min(1, minMessage)
    .max(BOOKING_MAX_PHOTOS, `সর্বোচ্চ ${BOOKING_MAX_PHOTOS}টা ছবি দেওয়া যাবে`)
    .refine((keys) => new Set(keys).size === keys.length, 'একই ছবি দুবার দেওয়া যাবে না');

// ── Bodies ──────────────────────────────────────────────────────────────

/** Admin: POST /admin/bookings/:id/assign */
export const assignBookingBodySchema = z
  .object({ workerId: idSchema, note: optionalNote })
  .meta({ id: 'AssignBookingBody' });

/** Worker accept: no body. */
export const emptyBookingActionBodySchema = z.object({}).meta({ id: 'EmptyBookingActionBody' });

/** Reject (worker), unassign (admin), dispute (customer), cancel (customer or admin). */
export const bookingReasonBodySchema = z.object({ reason }).meta({ id: 'BookingReasonBody' });

/** Worker: POST /bookings/:id/start, with photos taken before the work. */
export const startBookingBodySchema = z
  .object({
    mediaKeys: photos('কাজের আগের অন্তত একটা ছবি দিন').meta({
      description: 'BOOKING_BEFORE upload keys.',
    }),
  })
  .meta({ id: 'StartBookingBody' });

/** Worker: POST /bookings/:id/complete, with the final bill and photos after the work. */
export const completeBookingBodySchema = z
  .object({
    finalAmount: poishaSchema
      .refine((value) => value > 0, 'মোট বিল লিখুন')
      .refine((value) => value <= BOOKING_MAX_FINAL_AMOUNT, 'বিলের পরিমাণ ঠিক আছে কিনা দেখুন'),
    mediaKeys: photos('কাজের পরের অন্তত একটা ছবি দিন').meta({
      description: 'BOOKING_AFTER upload keys.',
    }),
    note: optionalNote,
  })
  .meta({ id: 'CompleteBookingBody' });

/** Admin for the worker: POST /admin/bookings/:id/complete, the bill without photos. */
export const adminCompleteBookingBodySchema = completeBookingBodySchema
  .pick({ finalAmount: true, note: true })
  .meta({ id: 'AdminCompleteBookingBody' });
export type AdminCompleteBookingBody = z.input<typeof adminCompleteBookingBodySchema>;
export type AdminCompleteBookingData = z.output<typeof adminCompleteBookingBodySchema>;

/** Customer (or admin on their behalf): how the customer paid the worker. */
export const confirmBookingBodySchema = z
  .object({ paymentMethod: customerPaymentMethodSchema })
  .meta({ id: 'ConfirmBookingBody' });

/** Admin settles a dispute in the worker's favour (→ CONFIRMED). "Job cancelled" is CANCEL. */
export const resolveBookingBodySchema = z
  .object({
    note: z.string().trim().min(1, 'নিষ্পত্তির বিবরণ লিখুন').max(BOOKING_REASON_MAX_LENGTH),
    paymentMethod: customerPaymentMethodSchema,
  })
  .meta({ id: 'ResolveBookingBody' });

/** The body each action takes. api: validate with this; apps: build the form from it. */
export const BOOKING_ACTION_BODY_SCHEMAS = {
  ASSIGN: assignBookingBodySchema,
  ACCEPT: emptyBookingActionBodySchema,
  REJECT: bookingReasonBodySchema,
  UNASSIGN: bookingReasonBodySchema,
  START: startBookingBodySchema,
  COMPLETE: completeBookingBodySchema,
  CONFIRM: confirmBookingBodySchema,
  DISPUTE: bookingReasonBodySchema,
  RESOLVE: resolveBookingBodySchema,
  CANCEL: bookingReasonBodySchema,
} as const satisfies Record<BookingAction, z.ZodType>;

export type BookingActionBody<A extends BookingAction> = z.input<
  (typeof BOOKING_ACTION_BODY_SCHEMAS)[A]
>;
export type BookingActionData<A extends BookingAction> = z.output<
  (typeof BOOKING_ACTION_BODY_SCHEMAS)[A]
>;

/** Actions only the admin takes go under /admin. */
const ADMIN_ONLY_ACTIONS: readonly BookingAction[] = ['ASSIGN', 'UNASSIGN', 'RESOLVE'];

/** Route for an action, relative to /api/v1: e.g. /bookings/:id/start, /admin/bookings/:id/assign. */
export function bookingActionPath(action: BookingAction, bookingId = ':id'): string {
  const base = ADMIN_ONLY_ACTIONS.includes(action) ? '/admin/bookings' : '/bookings';
  return `${base}/${bookingId}/${action.toLowerCase()}`;
}

/** The worker's steps the admin may take for them: their own routes, without photos. */
export const ON_BEHALF_ACTIONS = ['ACCEPT', 'START', 'COMPLETE'] as const;
export type OnBehalfAction = (typeof ON_BEHALF_ACTIONS)[number];

/** Route of a step taken for the worker, e.g. /admin/bookings/:id/accept. */
export function onBehalfActionPath(action: OnBehalfAction, bookingId = ':id'): string {
  return `/admin/bookings/${bookingId}/${action.toLowerCase()}`;
}

export const BOOKING_ACTION_PATHS = Object.fromEntries(
  BOOKING_ACTIONS.map((action) => [action, bookingActionPath(action)]),
) as Record<BookingAction, string>;

// ── GET /admin/bookings/:id/candidates ──────────────────────────────────

/**
 * Workers the admin may assign: APPROVED, with the booking's skill. Same area (or an area inside
 * it) first; `includeOtherAreas=true` also lists the rest. Sorted: requested worker, no clash,
 * online, rating.
 */
export const assignCandidatesQuerySchema = z
  .object({
    includeOtherAreas: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .meta({ id: 'AssignCandidatesQuery' });
export type AssignCandidatesQuery = z.output<typeof assignCandidatesQuerySchema>;

export const assignCandidateSchema = workerCardSchema
  .extend({
    phone: z.string().meta({ description: 'Admin only, to call before assigning.' }),
    isRequested: z.boolean().meta({ description: 'The worker the customer picked.' }),
    inArea: z.boolean(),
    clashingBookingNos: z
      .array(z.string())
      .meta({ description: 'Their bookings too close to this one; empty = free.' }),
  })
  .meta({ id: 'AssignCandidate' });
export type AssignCandidate = z.infer<typeof assignCandidateSchema>;
