/**
 * Review contract (Phase F, M12a): a customer rates the worker once a booking is CONFIRMED.
 *
 * NOT checked here (apps/api must do it in the service):
 * - the booking belongs to the caller, otherwise 404 BOOKING_NOT_FOUND
 * - `reviewProblem(booking, now)` with the server clock (REVIEW_NOT_ALLOWED / REVIEW_WINDOW_CLOSED)
 * - one review per booking: `reviews.booking_id` is unique, a duplicate is REVIEW_ALREADY_EXISTS
 * - in the same transaction: insert the review, then set `workers.rating_count` and
 *   `workers.avg_rating = averageRating(SUM(rating), COUNT(*))` from the worker's reviews,
 *   plus an `audit_logs` row REVIEW_CREATED
 * - GET /workers/:id/reviews only for APPROVED workers (404 NOT_FOUND otherwise), newest first,
 *   customer name through `reviewerFirstName()`, never the phone
 * - a hidden review (`hiddenAt`) is never public and does not count in the rating; hiding and
 *   showing recompute the worker's rating in the same transaction, audit REVIEW_HIDDEN/REVIEW_SHOWN
 */
import { z } from 'zod';

import { idSchema, paginationQuerySchema, type ApiErrorCode } from './common.ts';
import type { BookingStatus } from './enums.ts';

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const REVIEW_COMMENT_MAX_LENGTH = 1000;
/** A review can be given up to this many days after the booking was confirmed (decision D1). */
export const REVIEW_WINDOW_DAYS = 30;

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

export const ratingSchema = z
  .number()
  .int('১ থেকে ৫ তারা দিন')
  .min(RATING_MIN, '১ থেকে ৫ তারা দিন')
  .max(RATING_MAX, '১ থেকে ৫ তারা দিন')
  .meta({ id: 'Rating', example: 5 });

// ── Rules ───────────────────────────────────────────────────────────────

export type ReviewProblem = 'NOT_CONFIRMED' | 'WINDOW_CLOSED';

/** Error code the api returns for each problem (409). */
export const REVIEW_PROBLEM_ERROR_CODES = {
  NOT_CONFIRMED: 'REVIEW_NOT_ALLOWED',
  WINDOW_CLOSED: 'REVIEW_WINDOW_CLOSED',
} as const satisfies Record<ReviewProblem, ApiErrorCode>;

/**
 * null when the customer may review this booking at `now`, otherwise why not.
 * Ownership and "already reviewed" are checked by the api.
 */
export function reviewProblem(
  booking: { status: BookingStatus; confirmedAt: Date | string | null },
  now: Date,
): ReviewProblem | null {
  if (booking.status !== 'CONFIRMED' || booking.confirmedAt === null) return 'NOT_CONFIRMED';
  const confirmedAt = new Date(booking.confirmedAt).getTime();
  if (now.getTime() > confirmedAt + REVIEW_WINDOW_DAYS * 24 * 60 * 60_000) return 'WINDOW_CLOSED';
  return null;
}

export function canReview(
  booking: { status: BookingStatus; confirmedAt: Date | string | null },
  now: Date,
): boolean {
  return reviewProblem(booking, now) === null;
}

/** Average of all ratings, rounded to 2 decimals to fit `workers.avg_rating` DECIMAL(3,2). */
export function averageRating(sum: number, count: number): number {
  if (count <= 0) return 0;
  return Math.round((sum / count) * 100) / 100;
}

/** Only the first word of the customer's name is shown publicly (decision D2). */
export function reviewerFirstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

// ── POST /bookings/:id/review (customer) ────────────────────────────────

export const createReviewBodySchema = z
  .object({
    rating: ratingSchema,
    comment: z
      .string()
      .trim()
      .max(REVIEW_COMMENT_MAX_LENGTH, 'মন্তব্য অনেক লম্বা')
      .optional()
      .transform((value) => (value ? value : null))
      .meta({ description: 'Optional. Empty text is stored as null.' }),
  })
  .meta({ id: 'CreateReviewBody' });
export type CreateReviewBody = z.input<typeof createReviewBodySchema>;
export type CreateReviewData = z.output<typeof createReviewBodySchema>;

export const reviewSchema = z
  .object({
    id: idSchema,
    bookingId: idSchema,
    workerId: idSchema,
    rating: ratingSchema,
    comment: z.string().nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'Review' });
export type Review = z.infer<typeof reviewSchema>;

// ── GET /workers/:id/reviews (public) ───────────────────────────────────

export const listWorkerReviewsQuerySchema = paginationQuerySchema.meta({
  id: 'ListWorkerReviewsQuery',
});
export type ListWorkerReviewsQuery = z.output<typeof listWorkerReviewsQuerySchema>;

export const publicReviewSchema = z
  .object({
    id: idSchema,
    rating: ratingSchema,
    comment: z.string().nullable(),
    customerName: z
      .string()
      .nullable()
      .meta({ description: 'reviewerFirstName(): first word only, never the phone.' }),
    createdAt: timestampSchema,
  })
  .meta({ id: 'PublicReview' });
export type PublicReview = z.infer<typeof publicReviewSchema>;

const countSchema = z.number().int().nonnegative();

/** How many reviews gave each star, e.g. { "5": 12, "4": 3, "3": 0, "2": 0, "1": 1 }. */
export const ratingBreakdownSchema = z
  .object({
    '5': countSchema,
    '4': countSchema,
    '3': countSchema,
    '2': countSchema,
    '1': countSchema,
  })
  .meta({ id: 'RatingBreakdown' });
export type RatingBreakdown = z.infer<typeof ratingBreakdownSchema>;

export const workerReviewsResponseSchema = z
  .object({
    data: z.array(publicReviewSchema),
    meta: z.object({
      nextCursor: z.string().nullable(),
      avgRating: z.number().min(0).max(RATING_MAX).meta({ example: 4.8 }),
      ratingCount: countSchema,
      breakdown: ratingBreakdownSchema,
    }),
  })
  .meta({ id: 'WorkerReviewsResponse' });
export type WorkerReviewsResponse = z.infer<typeof workerReviewsResponseSchema>;

// ── GET /admin/reviews, PATCH /admin/reviews/:id (staff) ────────────────

export const adminReviewSchema = reviewSchema
  .extend({
    bookingNo: z.string(),
    hiddenAt: timestampSchema.nullable(),
    customer: z.object({ id: idSchema, name: z.string().nullable() }),
    worker: z.object({
      id: idSchema,
      name: z.string().nullable(),
      workerCode: z.string().nullable(),
    }),
  })
  .meta({ id: 'AdminReview' });
export type AdminReview = z.infer<typeof adminReviewSchema>;

export const adminListReviewsQuerySchema = paginationQuerySchema
  .extend({
    rating: z.coerce.number().int().min(RATING_MIN).max(RATING_MAX).optional(),
    hidden: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    workerId: idSchema.optional(),
  })
  .meta({ id: 'AdminListReviewsQuery' });
export type AdminListReviewsQuery = z.output<typeof adminListReviewsQuerySchema>;

export const adminUpdateReviewBodySchema = z
  .object({ hidden: z.boolean() })
  .meta({ id: 'AdminUpdateReviewBody' });
export type AdminUpdateReviewBody = z.infer<typeof adminUpdateReviewBodySchema>;

// ── Messages ────────────────────────────────────────────────────────────

/** Bangla `error.message` for the review error codes. */
export const REVIEW_ERROR_MESSAGES = {
  REVIEW_ALREADY_EXISTS: 'এই কাজের রিভিউ আগেই দেওয়া হয়েছে',
  REVIEW_NOT_ALLOWED: 'কাজ নিশ্চিত হওয়ার পরেই রিভিউ দেওয়া যায়',
  REVIEW_WINDOW_CLOSED: `কাজ নিশ্চিত হওয়ার ${REVIEW_WINDOW_DAYS} দিনের মধ্যে রিভিউ দিতে হয়`,
} as const satisfies Partial<Record<ApiErrorCode, string>>;
