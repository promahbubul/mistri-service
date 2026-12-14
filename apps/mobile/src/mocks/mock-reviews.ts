/**
 * Fake POST /bookings/:id/review for the mock API: one review per confirmed booking. The rules
 * come from src/contracts (reviewProblem), like the api.
 */
import {
  averageRating,
  createReviewBodySchema,
  dataResponse,
  REVIEW_ERROR_MESSAGES,
  REVIEW_PROBLEM_ERROR_CODES,
  reviewProblem,
  reviewSchema,
  type AuthUser,
  type Review,
} from '@/contracts';

import type { StoredBooking } from './mock-bookings';
import { fail, fakeUuid, ok, validationError, type MockPerson, type MockResult } from './mock-http';
import type { NotifyInput } from './mock-notifications';

const NOT_FOUND = () => fail(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');

export function reviewRoute(
  bookingId: string,
  body: unknown,
  customer: AuthUser,
  bookings: readonly StoredBooking[],
  accounts: readonly MockPerson[],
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
    id: fakeUuid(),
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
