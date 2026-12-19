/**
 * Fake review routes for the MSW handlers: POST /bookings/:id/review (one per confirmed booking),
 * GET /admin/reviews and PATCH /admin/reviews/:id. The rules come from src/contracts.
 */
import {
  adminListReviewsQuerySchema,
  adminReviewSchema,
  adminUpdateReviewBodySchema,
  averageRating,
  createReviewBodySchema,
  dataResponse,
  paginatedResponse,
  REVIEW_ERROR_MESSAGES,
  REVIEW_PROBLEM_ERROR_CODES,
  reviewProblem,
  reviewSchema,
  type AdminReview,
  type AuthUser,
  type Review,
} from '@/contracts';

import type { WorkerAccount } from './admin-workers';
import {
  fail,
  NOT_FOUND,
  ok,
  page,
  validationError,
  type MockResult,
  type StoredBooking,
} from './bookings';
import type { NotifyInput } from './notifications';

export function reviewRoute(
  bookingId: string,
  body: unknown,
  customer: AuthUser,
  bookings: readonly StoredBooking[],
  accounts: readonly WorkerAccount[],
  reviews: Review[],
  tell: (event: NotifyInput) => void,
): MockResult {
  if (customer.role !== 'CUSTOMER') return fail(403, 'FORBIDDEN', 'শুধু গ্রাহক রেটিং দিতে পারেন');
  const parsed = createReviewBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const booking = bookings.find((b) => b.id === bookingId && b.customer.id === customer.id);
  if (!booking) return NOT_FOUND();
  const problem = reviewProblem(booking, new Date());
  if (problem) {
    const code = REVIEW_PROBLEM_ERROR_CODES[problem];
    return fail(409, code, REVIEW_ERROR_MESSAGES[code]);
  }
  if (!booking.worker) return NOT_FOUND();
  if (reviews.some((r) => r.bookingId === bookingId)) {
    return fail(409, 'REVIEW_ALREADY_EXISTS', REVIEW_ERROR_MESSAGES.REVIEW_ALREADY_EXISTS);
  }

  const review: Review = {
    id: crypto.randomUUID(),
    bookingId,
    workerId: booking.worker.id,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  reviews.push(review);
  const account = accounts.find((a) => a.worker && a.worker.id === review.workerId);
  if (account?.worker) {
    const { avgRating, ratingCount } = account.worker;
    const count = ratingCount + 1;
    account.worker = {
      ...account.worker,
      avgRating: averageRating(avgRating * ratingCount + review.rating, count),
      ratingCount: count,
    };
  }
  tell({
    type: 'REVIEW_RECEIVED',
    params: { rating: review.rating, customerName: customer.name ?? undefined },
    data: { bookingId },
    to: { WORKER: account?.user.id },
    actorId: customer.id,
  });
  return ok(dataResponse(reviewSchema), { data: review }, 201);
}

/** Two old reviews of a finished job, so the staff's list is not empty; not in the worker's count. */
export function seedAdminReviews(bookings: readonly StoredBooking[]): AdminReview[] {
  const done = bookings.filter((b) => b.status === 'CONFIRMED' && b.worker);
  const texts = [
    { rating: 5, comment: 'খুব ভালো কাজ করেছেন, সময়মতো এসেছেন।', hidden: false },
    { rating: 1, comment: 'ফোন ধরেননি, ব্যবহারও ভালো লাগেনি।', hidden: true },
  ];
  return texts.flatMap(({ rating, comment, hidden }, i) => {
    const booking = done[i % done.length];
    if (!booking?.worker) return [];
    const at = new Date(Date.parse(booking.createdAt) + (i + 1) * 60 * 60_000).toISOString();
    return {
      id: `0193b3c4-0000-7000-8000-00000000710${i}`,
      bookingId: booking.id,
      bookingNo: booking.bookingNo,
      workerId: booking.worker.id,
      rating,
      comment,
      createdAt: at,
      hiddenAt: hidden ? at : null,
      customer: { id: booking.customer.id, name: booking.customer.name },
      worker: {
        id: booking.worker.id,
        name: booking.worker.name,
        workerCode: booking.worker.workerCode,
      },
    };
  });
}

/** What a new review looks like in the staff's list. */
export function toAdminReview(review: Review, booking: StoredBooking): AdminReview {
  const { customer, worker } = booking;
  return {
    ...review,
    bookingNo: booking.bookingNo,
    hiddenAt: null,
    customer: { id: customer.id, name: customer.name },
    worker: {
      id: review.workerId,
      name: worker?.name ?? null,
      workerCode: worker?.workerCode ?? null,
    },
  };
}

/** `id` is empty for the list. The caller checks that the user is staff. */
export function adminReviewRoute(
  id: string,
  body: unknown,
  query: Record<string, unknown>,
  reviews: readonly AdminReview[],
): MockResult {
  if (id) {
    const parsed = adminUpdateReviewBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error.issues);
    const review = reviews.find((r) => r.id === id);
    if (!review) return fail(404, 'NOT_FOUND', 'রিভিউ পাওয়া যায়নি');
    review.hiddenAt = parsed.data.hidden ? (review.hiddenAt ?? new Date().toISOString()) : null;
    return ok(dataResponse(adminReviewSchema), { data: review });
  }
  const parsed = adminListReviewsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { rating, hidden, workerId } = parsed.data;
  const rows = reviews
    .filter(
      (r) =>
        (rating === undefined || r.rating === rating) &&
        (hidden === undefined || (r.hiddenAt !== null) === hidden) &&
        (!workerId || r.workerId === workerId),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return ok(paginatedResponse(adminReviewSchema), page(rows, parsed.data));
}
