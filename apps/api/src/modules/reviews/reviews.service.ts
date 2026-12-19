import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  averageRating,
  REVIEW_ERROR_MESSAGES,
  REVIEW_PROBLEM_ERROR_CODES,
  idSchema,
  reviewProblem,
  type AdminListReviewsQuery,
  type AdminReview,
  type BookingStatus,
  type CreateReviewData,
  type Review,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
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

const adminInclude = {
  booking: { select: { bookingNo: true } },
  customer: { select: { id: true, name: true } },
  worker: { select: { id: true, workerCode: true, user: { select: { name: true } } } },
} as const satisfies Prisma.ReviewInclude;

function toAdminReview(
  row: Prisma.ReviewGetPayload<{ include: typeof adminInclude }>,
): AdminReview {
  return {
    id: row.id,
    bookingId: row.bookingId,
    bookingNo: row.booking.bookingNo,
    workerId: row.workerId,
    rating: row.rating,
    comment: row.comment,
    hiddenAt: row.hiddenAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    customer: row.customer,
    worker: { id: row.worker.id, name: row.worker.user.name, workerCode: row.worker.workerCode },
  };
}

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

/**
 * Sets the worker's avg_rating and rating_count from their visible reviews. The caller holds the
 * lock on the worker row; the locking read sees every committed review (no stale snapshot).
 */
async function recomputeRating(tx: Prisma.TransactionClient, workerId: string) {
  const [totals] = await tx.$queryRaw<
    { total: number | bigint | string | null; count: number | bigint }[]
  >`SELECT SUM(rating) AS total, COUNT(*) AS count
    FROM reviews WHERE worker_id = ${workerId} AND hidden_at IS NULL FOR UPDATE`;
  const ratingCount = Number(totals?.count ?? 0);
  const avgRating = averageRating(Number(totals?.total ?? 0), ratingCount);
  await tx.worker.update({
    where: { id: workerId },
    data: { avgRating: new Prisma.Decimal(avgRating.toFixed(2)), ratingCount },
  });
  return { avgRating, ratingCount };
}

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
          const { avgRating, ratingCount } = await recomputeRating(tx, workerId);
          await tx.auditLog.create({
            data: {
              actorId: auth.userId,
              action: 'REVIEW_CREATED',
              entity: 'Review',
              entityId: review.id,
              before: Prisma.DbNull,
              after: { bookingId, workerId, rating: body.rating, avgRating, ratingCount },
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

    /** GET /admin/reviews: every review, newest first, hidden ones included. */
    async adminList(
      query: AdminListReviewsQuery,
    ): Promise<{ data: AdminReview[]; meta: { nextCursor: string | null } }> {
      const cursor = decodeCursor(query.cursor, cursorSchema);
      const at = cursor ? new Date(cursor.t) : null;
      const rows = await prisma.review.findMany({
        where: {
          ...(query.rating !== undefined ? { rating: query.rating } : {}),
          ...(query.workerId ? { workerId: query.workerId } : {}),
          ...(query.hidden === true ? { hiddenAt: { not: null } } : {}),
          ...(query.hidden === false ? { hiddenAt: null } : {}),
          ...(cursor && at
            ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
            : {}),
        },
        include: adminInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return { data: page.items.map(toAdminReview), meta: { nextCursor: page.nextCursor } };
    },

    /** PATCH /admin/reviews/:id: hide or show; the worker's rating follows. */
    async setHidden(
      adminId: string,
      id: string,
      hidden: boolean,
      meta: RequestMeta,
    ): Promise<AdminReview> {
      const row = await prisma.$transaction(async (tx) => {
        const found = await tx.review.findUnique({ where: { id }, select: { workerId: true } });
        if (!found) throw new AppError(404, 'NOT_FOUND', 'রিভিউ পাওয়া যায়নি');
        await tx.$queryRaw`SELECT id FROM workers WHERE id = ${found.workerId} FOR UPDATE`;
        const { count } = await tx.review.updateMany({
          where: { id, hiddenAt: hidden ? null : { not: null } },
          data: { hiddenAt: hidden ? now() : null },
        });
        if (count > 0) {
          const rating = await recomputeRating(tx, found.workerId);
          await tx.auditLog.create({
            data: {
              actorId: adminId,
              action: hidden ? 'REVIEW_HIDDEN' : 'REVIEW_SHOWN',
              entity: 'Review',
              entityId: id,
              before: { hidden: !hidden },
              after: { hidden, workerId: found.workerId, ...rating },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
        }
        return tx.review.findUniqueOrThrow({ where: { id }, include: adminInclude });
      });
      return toAdminReview(row);
    },
  };
}

export type ReviewsService = ReturnType<typeof createReviewsService>;
