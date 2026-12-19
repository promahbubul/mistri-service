import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  areaWithDescendants,
  idSchema,
  reviewerFirstName,
  WORKER_SORTS,
  type ListWorkerReviewsQuery,
  type ListWorkersQuery,
  type PublicReview,
  type RatingBreakdown,
  type WorkerCard,
  type WorkerProfile,
  type WorkerReviewsResponse,
  type WorkerSort,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';

import { toWorkerCard, toWorkerProfile, workerInclude } from './workers.mapper.ts';

export interface WorkerSearchServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'tryPublicUrl'>;
}

/** Only these workers are public: approved, and their login not blocked. */
const PUBLIC_WORKER = {
  status: 'APPROVED',
  user: { status: 'ACTIVE' },
} satisfies Prisma.WorkerWhereInput;

const workerNotFound = () => new AppError(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');

/** `v` is the last row's sort value as a string (avg_rating is a DECIMAL). */
const workerCursorSchema = z.object({
  s: z.enum(WORKER_SORTS),
  v: z.string().regex(/^\d+(\.\d+)?$/),
  id: idSchema,
});

const reviewCursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

/** Highest first, then by id so the order is stable across pages. */
function sortOf(
  sort: WorkerSort,
  row: { avgRating: Prisma.Decimal; totalJobs: number; experienceYears: number },
) {
  switch (sort) {
    case 'rating':
      return row.avgRating.toString();
    case 'jobs':
      return String(row.totalJobs);
    case 'experience':
      return String(row.experienceYears);
  }
}

function orderBy(sort: WorkerSort): Prisma.WorkerOrderByWithRelationInput[] {
  switch (sort) {
    case 'rating':
      return [{ avgRating: 'desc' }, { id: 'asc' }];
    case 'jobs':
      return [{ totalJobs: 'desc' }, { id: 'asc' }];
    case 'experience':
      return [{ experienceYears: 'desc' }, { id: 'asc' }];
  }
}

/** Rows after the cursor in `orderBy(sort)` order. */
function after(sort: WorkerSort, v: string, id: string): Prisma.WorkerWhereInput {
  switch (sort) {
    case 'rating': {
      const value = new Prisma.Decimal(v);
      return { OR: [{ avgRating: { lt: value } }, { avgRating: value, id: { gt: id } }] };
    }
    case 'jobs': {
      const value = Number(v);
      return { OR: [{ totalJobs: { lt: value } }, { totalJobs: value, id: { gt: id } }] };
    }
    case 'experience': {
      const value = Number(v);
      return {
        OR: [{ experienceYears: { lt: value } }, { experienceYears: value, id: { gt: id } }],
      };
    }
  }
}

export function createWorkerSearchService({ prisma, storage }: WorkerSearchServiceDeps) {
  async function findPublic(id: string) {
    const row = await prisma.worker.findFirst({
      where: { id, ...PUBLIC_WORKER },
      include: workerInclude,
    });
    if (!row) throw workerNotFound();
    return row;
  }

  return {
    /** GET /workers: approved workers only, never a phone number or NID. */
    async search(
      query: ListWorkersQuery,
    ): Promise<{ items: WorkerCard[]; nextCursor: string | null }> {
      const cursor = decodeCursor(query.cursor, workerCursorSchema);
      // A cursor from another sort order would skip or repeat rows.
      if (cursor && cursor.s !== query.sort) {
        throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
          { path: 'query.cursor', message: 'সাজানোর ধরন বদলালে আবার শুরু থেকে দেখুন' },
        ]);
      }

      let areaIds: number[] | undefined;
      if (query.area !== undefined) {
        // The area table is small (one upazila): load it once per search to walk the tree.
        const areas = await prisma.area.findMany({
          where: { isActive: true },
          select: { id: true, nameBn: true, nameEn: true, type: true, parentId: true },
        });
        areaIds = areaWithDescendants(areas, query.area);
      }

      const filters: Prisma.WorkerWhereInput[] = [
        PUBLIC_WORKER,
        ...(query.skill !== undefined ? [{ skills: { some: { skillId: query.skill } } }] : []),
        ...(query.group ? [{ skills: { some: { skill: { group: query.group } } } }] : []),
        ...(areaIds ? [{ areas: { some: { areaId: { in: areaIds } } } }] : []),
        ...(query.online !== undefined
          ? [{ availability: query.online ? ('ONLINE' as const) : { not: 'ONLINE' as const } }]
          : []),
        ...(cursor ? [after(query.sort, cursor.v, cursor.id)] : []),
      ];

      const rows = await prisma.worker.findMany({
        where: { AND: filters },
        include: workerInclude,
        orderBy: orderBy(query.sort),
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        s: query.sort,
        v: sortOf(query.sort, row),
        id: row.id,
      }));
      return {
        items: page.items.map((row) => toWorkerCard(row, storage)),
        nextCursor: page.nextCursor,
      };
    },

    /** GET /workers/:id: 404 unless the worker is public. */
    async getProfile(id: string): Promise<WorkerProfile> {
      return toWorkerProfile(await findPublic(id), storage);
    },

    /** GET /workers/:id/reviews: newest first, the customer's first name only. */
    async listReviews(id: string, query: ListWorkerReviewsQuery): Promise<WorkerReviewsResponse> {
      const worker = await prisma.worker.findFirst({
        where: { id, ...PUBLIC_WORKER },
        select: { id: true, avgRating: true, ratingCount: true },
      });
      if (!worker) throw workerNotFound();

      const cursor = decodeCursor(query.cursor, reviewCursorSchema);
      const at = cursor ? new Date(cursor.t) : undefined;
      const [rows, counts] = await Promise.all([
        prisma.review.findMany({
          where: {
            workerId: worker.id,
            hiddenAt: null,
            ...(cursor && at
              ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
              : {}),
          },
          include: { customer: { select: { name: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: query.limit + 1,
        }),
        prisma.review.groupBy({
          by: ['rating'],
          where: { workerId: worker.id, hiddenAt: null },
          _count: { _all: true },
        }),
      ]);

      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      const breakdown: RatingBreakdown = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };
      for (const { rating, _count } of counts) {
        const star = String(rating);
        if (star === '1' || star === '2' || star === '3' || star === '4' || star === '5') {
          breakdown[star] = _count._all;
        }
      }
      const data: PublicReview[] = page.items.map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        customerName: reviewerFirstName(row.customer.name),
        createdAt: row.createdAt.toISOString(),
      }));
      return {
        data,
        meta: {
          nextCursor: page.nextCursor,
          avgRating: worker.avgRating.toNumber(),
          ratingCount: worker.ratingCount,
          breakdown,
        },
      };
    },
  };
}

export type WorkerSearchService = ReturnType<typeof createWorkerSearchService>;
