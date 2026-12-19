/**
 * Booking contract (Phase E, M11 part 1): create, list and detail.
 * The state machine is in booking-transitions.ts; the action bodies (assign, start, …) follow in M11b.
 *
 * NOT checked here (apps/api must do it in the service):
 * - skill and area exist and are active; requestedWorkerId is an APPROVED worker with that skill
 * - every mediaKey is a BOOKING_REQUEST upload of the caller (`isUploadKeyOwnedBy`)
 * - `isSchedulable(scheduledAt, now)` with the server clock
 * - bookingNo from `counters` inside the create transaction (`buildBookingNo`), plus the first
 *   booking_status_logs row (fromStatus null → PENDING)
 * - a CUSTOMER sees only their own bookings, a WORKER only those assigned to them (404 otherwise)
 * - phone numbers only where `canSeeContact` allows; `actions` = availableActions(status, role)
 */
import { z } from 'zod';

import { bookingActionSchema } from './booking-transitions.ts';
import { areaSchema, catalogIdSchema, skillSchema } from './catalog.ts';
import { idSchema, paginationQuerySchema, poishaSchema } from './common.ts';
import {
  BOOKING_STATUSES,
  actingRole,
  bookingMediaKindSchema,
  bookingStatusSchema,
  roleSchema,
  type BookingStatus,
  type Role,
} from './enums.ts';
import { uploadKeySchema } from './uploads.ts';

export const BOOKING_MAX_PHOTOS = 5;
/** ৳5,00,000 for one job: a typo guard, not a business rule. */
export const BOOKING_MAX_FINAL_AMOUNT = 500_000 * 100;
export const BOOKING_ADDRESS_MIN_LENGTH = 5;
export const BOOKING_ADDRESS_MAX_LENGTH = 500;
export const BOOKING_DESCRIPTION_MIN_LENGTH = 10;
export const BOOKING_DESCRIPTION_MAX_LENGTH = 2000;
/** A booking must be at least this far ahead, so the admin has time to assign a worker. */
export const BOOKING_MIN_LEAD_MINUTES = 60;
export const BOOKING_MAX_DAYS_AHEAD = 30;

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── Booking number: B26-000123 ──────────────────────────────────────────

export const bookingNoSchema = z
  .string()
  .regex(/^B\d{2}-\d{6}$/, 'সঠিক বুকিং নম্বর নয়')
  .meta({ id: 'BookingNo', example: 'B26-000123' });

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** `B` + two-digit year in Asia/Dhaka + six-digit counter, e.g. B26-000123. */
export function buildBookingNo(sequence: number, at: Date): string {
  const year = new Date(at.getTime() + DHAKA_OFFSET_MS).getUTCFullYear() % 100;
  return `B${String(year).padStart(2, '0')}-${String(sequence).padStart(6, '0')}`;
}

// ── Schedule ────────────────────────────────────────────────────────────

export type ScheduleProblem = 'TOO_SOON' | 'TOO_FAR' | 'INVALID';

export const SCHEDULE_PROBLEM_MESSAGES: Record<ScheduleProblem, string> = {
  TOO_SOON: `এখন থেকে অন্তত ${BOOKING_MIN_LEAD_MINUTES} মিনিট পরের সময় দিন`,
  TOO_FAR: `${BOOKING_MAX_DAYS_AHEAD} দিনের মধ্যে একটা সময় দিন`,
  INVALID: 'সঠিক সময় নয়',
};

/** null when `scheduledAt` is bookable at `now`, otherwise why not. The api passes its own clock. */
export function scheduleProblem(scheduledAt: Date | string, now: Date): ScheduleProblem | null {
  const at = new Date(scheduledAt).getTime();
  if (Number.isNaN(at)) return 'INVALID';
  if (at < now.getTime() + BOOKING_MIN_LEAD_MINUTES * 60_000) return 'TOO_SOON';
  if (at > now.getTime() + BOOKING_MAX_DAYS_AHEAD * 24 * 60 * 60_000) return 'TOO_FAR';
  return null;
}

export function isSchedulable(scheduledAt: Date | string, now: Date): boolean {
  return scheduleProblem(scheduledAt, now) === null;
}

/** A booking taken by phone may be for right now; a few minutes pass while the admin types. */
export const STAFF_SCHEDULE_GRACE_MINUTES = 15;
export const STAFF_TOO_SOON_MESSAGE = 'পার হয়ে যাওয়া সময় দেওয়া যাবে না';

/** Like scheduleProblem(), for the admin: no lead time, but not in the past either. */
export function staffScheduleProblem(scheduledAt: Date | string, now: Date): string | null {
  const at = new Date(scheduledAt).getTime();
  if (at < now.getTime() - STAFF_SCHEDULE_GRACE_MINUTES * 60_000) return STAFF_TOO_SOON_MESSAGE;
  const problem = scheduleProblem(scheduledAt, now);
  return problem && problem !== 'TOO_SOON' ? SCHEDULE_PROBLEM_MESSAGES[problem] : null;
}

// ── Contact visibility ──────────────────────────────────────────────────

/**
 * Customer and worker see each other's phone number once the worker has accepted, until the job
 * is confirmed or cancelled. The admin always sees both.
 */
export const CONTACT_VISIBLE_STATUSES: readonly BookingStatus[] = [
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED',
  'DISPUTED',
];

export function canSeeContact(status: BookingStatus, viewerRole: Role): boolean {
  return actingRole(viewerRole) === 'ADMIN' || CONTACT_VISIBLE_STATUSES.includes(status);
}

// ── POST /bookings (customer) ───────────────────────────────────────────

/** Rough box around Bangladesh: catches swapped or zero coordinates, nothing more. */
export const BANGLADESH_BOUNDS = { minLat: 20.5, maxLat: 26.7, minLng: 88.0, maxLng: 92.7 };

export const geoPointSchema = z
  .object({
    lat: z.number().min(BANGLADESH_BOUNDS.minLat).max(BANGLADESH_BOUNDS.maxLat),
    lng: z.number().min(BANGLADESH_BOUNDS.minLng).max(BANGLADESH_BOUNDS.maxLng),
  })
  .meta({ id: 'GeoPoint', example: { lat: 24.6312, lng: 90.2731 } });
export type GeoPoint = z.infer<typeof geoPointSchema>;

export const createBookingBodySchema = z
  .object({
    skillId: catalogIdSchema,
    areaId: catalogIdSchema,
    address: z
      .string()
      .trim()
      .min(BOOKING_ADDRESS_MIN_LENGTH, 'ঠিকানা লিখুন')
      .max(BOOKING_ADDRESS_MAX_LENGTH, 'ঠিকানা অনেক লম্বা'),
    location: geoPointSchema
      .optional()
      .meta({ description: 'Map pin; send lat and lng together or leave it out.' }),
    description: z
      .string()
      .trim()
      .min(BOOKING_DESCRIPTION_MIN_LENGTH, 'কী কাজ করাতে চান, একটু বিস্তারিত লিখুন')
      .max(BOOKING_DESCRIPTION_MAX_LENGTH, 'বিবরণ অনেক লম্বা'),
    scheduledAt: timestampSchema.meta({ description: 'UTC. See isSchedulable().' }),
    mediaKeys: z
      .array(uploadKeySchema)
      .max(BOOKING_MAX_PHOTOS, `সর্বোচ্চ ${BOOKING_MAX_PHOTOS}টা ছবি দেওয়া যাবে`)
      .refine((keys) => new Set(keys).size === keys.length, 'একই ছবি দুবার দেওয়া যাবে না')
      .default([])
      .meta({ description: 'BOOKING_REQUEST upload keys.' }),
    requestedWorkerId: idSchema
      .optional()
      .meta({ description: 'Worker the customer picked; the admin still decides.' }),
  })
  .meta({ id: 'CreateBookingBody' });
export type CreateBookingBody = z.input<typeof createBookingBodySchema>;
export type CreateBookingData = z.output<typeof createBookingBodySchema>;

// ── POST /admin/bookings, PATCH /admin/bookings/:id ─────────────────────

/** A booking the admin takes by phone for an existing customer; no photos. */
export const adminCreateBookingBodySchema = createBookingBodySchema
  .omit({ mediaKeys: true })
  .extend({ customerId: idSchema })
  .meta({ id: 'AdminCreateBookingBody' });
export type AdminCreateBookingBody = z.input<typeof adminCreateBookingBodySchema>;
export type AdminCreateBookingData = z.output<typeof adminCreateBookingBodySchema>;

export interface EditableBookingFields {
  /** areaId, address, description */
  details: boolean;
  scheduledAt: boolean;
  finalAmount: boolean;
}

/**
 * What the admin may correct: the place and the work until the job is closed, the time until the
 * work starts, the bill between COMPLETE and CONFIRM (afterwards the commission is counted).
 */
export function editableBookingFields(status: BookingStatus): EditableBookingFields {
  return {
    details: status !== 'CONFIRMED' && status !== 'CANCELLED',
    scheduledAt: status === 'PENDING' || status === 'ASSIGNED' || status === 'ACCEPTED',
    finalAmount: status === 'COMPLETED' || status === 'DISPUTED',
  };
}

export const adminUpdateBookingBodySchema = createBookingBodySchema
  .pick({ areaId: true, address: true, description: true, scheduledAt: true })
  .partial()
  .extend({
    finalAmount: poishaSchema
      .refine((value) => value > 0, 'মোট বিল লিখুন')
      .refine((value) => value <= BOOKING_MAX_FINAL_AMOUNT, 'বিলের পরিমাণ ঠিক আছে কিনা দেখুন')
      .optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'কিছু একটা বদলান')
  .meta({ id: 'AdminUpdateBookingBody', description: 'See editableBookingFields().' });
export type AdminUpdateBookingBody = z.input<typeof adminUpdateBookingBodySchema>;
export type AdminUpdateBookingData = z.output<typeof adminUpdateBookingBodySchema>;

// ── Responses ───────────────────────────────────────────────────────────

export const bookingCustomerSchema = z
  .object({
    id: idSchema,
    name: z.string().nullable(),
    phone: z.string().nullable().meta({ description: 'null unless canSeeContact().' }),
  })
  .meta({ id: 'BookingCustomer' });

export const bookingWorkerSchema = z
  .object({
    id: idSchema,
    workerCode: z.string().nullable().meta({ example: 'M247-001' }),
    name: z.string().nullable(),
    avatarUrl: z.url().nullable(),
    phone: z.string().nullable().meta({ description: 'null unless canSeeContact().' }),
  })
  .meta({ id: 'BookingWorker' });
export type BookingWorker = z.infer<typeof bookingWorkerSchema>;

export const bookingMediaSchema = z
  .object({
    id: idSchema,
    kind: bookingMediaKindSchema,
    url: z.url().meta({ description: 'Short-lived link (private file).' }),
    createdAt: timestampSchema,
  })
  .meta({ id: 'BookingMedia' });
export type BookingMedia = z.infer<typeof bookingMediaSchema>;

export const bookingTimelineEntrySchema = z
  .object({
    fromStatus: bookingStatusSchema.nullable(),
    toStatus: bookingStatusSchema,
    changedBy: z
      .object({ id: idSchema, name: z.string().nullable(), role: roleSchema })
      .nullable()
      .meta({ description: 'null = system' }),
    note: z.string().nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'BookingTimelineEntry' });
export type BookingTimelineEntry = z.infer<typeof bookingTimelineEntrySchema>;

/** One row in "আমার বুকিং" and the admin table. */
export const bookingSummarySchema = z
  .object({
    id: idSchema,
    bookingNo: bookingNoSchema,
    status: bookingStatusSchema,
    skill: skillSchema,
    area: areaSchema,
    scheduledAt: timestampSchema,
    finalAmount: poishaSchema.nullable(),
    worker: bookingWorkerSchema.nullable().meta({ description: 'The assigned worker.' }),
    createdAt: timestampSchema,
  })
  .meta({ id: 'BookingSummary' });
export type BookingSummary = z.infer<typeof bookingSummarySchema>;

export const bookingSchema = bookingSummarySchema
  .extend({
    address: z.string(),
    location: geoPointSchema.nullable(),
    description: z.string(),
    customer: bookingCustomerSchema,
    requestedWorker: bookingWorkerSchema.nullable(),
    media: z.array(bookingMediaSchema),
    timeline: z.array(bookingTimelineEntrySchema).meta({ description: 'Oldest first.' }),
    cancelledReason: z.string().nullable(),
    assignedAt: timestampSchema.nullable(),
    acceptedAt: timestampSchema.nullable(),
    startedAt: timestampSchema.nullable(),
    completedAt: timestampSchema.nullable(),
    confirmedAt: timestampSchema.nullable(),
    cancelledAt: timestampSchema.nullable(),
    actions: z
      .array(bookingActionSchema)
      .meta({ description: 'What the caller may do now: availableActions(status, role).' }),
  })
  .meta({ id: 'Booking' });
export type Booking = z.infer<typeof bookingSchema>;

// ── GET /bookings (customer or worker) ──────────────────────────────────

export const BOOKING_SCOPES = ['active', 'past'] as const;
export type BookingScope = (typeof BOOKING_SCOPES)[number];

const PAST_STATUSES: readonly BookingStatus[] = ['CONFIRMED', 'CANCELLED'];

/** "চলমান" = everything not finished yet, "আগের" = confirmed or cancelled. */
export function bookingStatusesForScope(scope: BookingScope): BookingStatus[] {
  return BOOKING_STATUSES.filter((status) => PAST_STATUSES.includes(status) === (scope === 'past'));
}

export const listBookingsQuerySchema = paginationQuerySchema
  .extend({
    scope: z.enum(BOOKING_SCOPES).optional(),
    status: bookingStatusSchema.optional(),
  })
  .meta({ id: 'ListBookingsQuery' });
export type ListBookingsQuery = z.output<typeof listBookingsQuerySchema>;

// ── GET /admin/bookings ─────────────────────────────────────────────────

export const adminListBookingsQuerySchema = paginationQuerySchema
  .extend({
    status: bookingStatusSchema.optional(),
    skill: catalogIdSchema.optional(),
    area: catalogIdSchema.optional(),
    workerId: idSchema.optional(),
    customerId: idSchema.optional(),
    from: timestampSchema.optional().meta({ description: 'scheduledAt ≥ from' }),
    to: timestampSchema.optional().meta({ description: 'scheduledAt < to' }),
    q: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .optional()
      .meta({ description: 'Booking number or customer phone.' }),
  })
  .refine((query) => !query.from || !query.to || Date.parse(query.from) < Date.parse(query.to), {
    path: ['to'],
    message: 'শেষের তারিখ শুরুর পরে হতে হবে',
  })
  .meta({ id: 'AdminListBookingsQuery' });
export type AdminListBookingsQuery = z.output<typeof adminListBookingsQuerySchema>;
