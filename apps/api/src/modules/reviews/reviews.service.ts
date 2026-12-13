import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  averageRating,
  REVIEW_ERROR_MESSAGES,
  REVIEW_PROBLEM_ERROR_CODES,
  reviewProblem,
  type BookingStatus,
  type CreateReviewData,
  type Review,
} from '../../contracts/index.ts';

import { AppError } from '../../shared/app-error.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { Notifier } from '../notifications/notifier.ts';

export interface ReviewsServiceDeps {
  prisma: PrismaClient;
  notifier: Notifier;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const bookingNotFound = () => new AppError(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');
const alreadyReviewed = () =>
  new AppError(409, 'REVIEW_ALREADY_EXISTS', REVIEW_ERROR_MESSAGES.REVIEW_ALREADY_EXISTS);

export function createReviewsService({
  prisma,
  notifier,
  now = () => new Date(),
}: ReviewsServiceDeps) {
  return {
    /**
     * POST /bookings/:id/review: the customer rates the worker once, within the window after
     * CONFIRMED. The worker's avg_rating and rating_count are recomputed from all their reviews
     * in the same transaction, with the worker row locked so parallel reviews do not race.
     */
    async create(
      auth: AuthContext,
      bookingId: string,
      body: CreateReviewData,
      meta: RequestMeta,
    ): Promise<Review> {
      try {
        const { review, created } = await prisma.$transaction(async (tx) => {
          const [booking] = await tx.$queryRaw<
            {
              status: BookingStatus;
              customerId: string;
              workerId: string | null;
              confirmedAt: Date | null;
            }[]
          >`SELECT status, customer_id AS customerId, worker_id AS workerId,
                   confirmed_at AS confirmedAt
            FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
          if (!booking || booking.customerId !== auth.userId) throw bookingNotFound();

          const problem = reviewProblem(booking, now());
          if (problem) {
            const code = REVIEW_PROBLEM_ERROR_CODES[problem];
            throw new AppError(409, code, REVIEW_ERROR_MESSAGES[code]);
          }
          if (booking.workerId === null) throw bookingNotFound();
          const existing = await tx.review.findUnique({ where: { bookingId } });
          if (existing) throw alreadyReviewed();

          const workerId = booking.workerId;
          await tx.$queryRaw`SELECT id FROM workers WHERE id = ${workerId} FOR UPDATE`;
          const review = await tx.review.create({
            data: {
              bookingId,
              customerId: auth.userId,
              workerId,
              rating: body.rating,
              comment: body.comment,
            },
          });
          // Read with the lock held, so this sees every committed review (no stale snapshot).
          const [totals] = await tx.$queryRaw<
            { total: number | bigint | string | null; count: number | bigint }[]
          >`SELECT SUM(rating) AS total, COUNT(*) AS count
            FROM reviews WHERE worker_id = ${workerId} FOR UPDATE`;
          const sum = Number(totals?.total ?? 0);
          const count = Number(totals?.count ?? 0);
          const avgRating = averageRating(sum, count);
          await tx.worker.update({
            where: { id: workerId },
            data: { avgRating: new Prisma.Decimal(avgRating.toFixed(2)), ratingCount: count },
          });
          await tx.auditLog.create({
            data: {
              actorId: auth.userId,
              action: 'REVIEW_CREATED',
              entity: 'Review',
              entityId: review.id,
              before: Prisma.DbNull,
              after: { bookingId, workerId, rating: body.rating, avgRating, ratingCount: count },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          const [worker, customer] = await Promise.all([
            tx.worker.findUniqueOrThrow({ where: { id: workerId }, select: { userId: true } }),
            tx.user.findUniqueOrThrow({ where: { id: auth.userId }, select: { name: true } }),
          ]);
          const created = await notifier.record(tx, {
            type: 'REVIEW_RECEIVED',
            params: {
              rating: body.rating,
              ...(customer.name ? { customerName: customer.name } : {}),
            },
            data: { bookingId },
            to: { workerUserId: worker.userId },
            actorId: auth.userId,
          });
          return { review, created };
        });
        void notifier.dispatch(created);
        return {
          id: review.id,
          bookingId,
          workerId: review.workerId,
          rating: review.rating,
          comment: review.comment,
          createdAt: review.createdAt.toISOString(),
        };
      } catch (err) {
        // Two requests for one booking at once: the unique booking_id index stops the second.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw alreadyReviewed();
        }
        throw err;
      }
    },
  };
}

export type ReviewsService = ReturnType<typeof createReviewsService>;
