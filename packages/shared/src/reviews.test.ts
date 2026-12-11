import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_ERROR_MESSAGES,
  REVIEW_PROBLEM_ERROR_CODES,
  REVIEW_WINDOW_DAYS,
  averageRating,
  canReview,
  createReviewBodySchema,
  listWorkerReviewsQuerySchema,
  publicReviewSchema,
  reviewProblem,
  reviewSchema,
  reviewerFirstName,
  workerReviewsResponseSchema,
} from './index.js';
import { createApiRegistry, generateOpenApiDocument } from './openapi.js';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const DAY = 24 * 60 * 60_000;
const confirmedAt = new Date('2026-12-01T10:00:00.000Z');

describe('createReviewBodySchema', () => {
  it('accepts 1 to 5 stars and trims the comment', () => {
    for (const rating of [1, 2, 3, 4, 5]) {
      expect(createReviewBodySchema.safeParse({ rating }).success).toBe(true);
    }
    expect(createReviewBodySchema.parse({ rating: 5, comment: '  ভালো কাজ  ' })).toEqual({
      rating: 5,
      comment: 'ভালো কাজ',
    });
  });

  it('stores a missing or blank comment as null', () => {
    expect(createReviewBodySchema.parse({ rating: 4 }).comment).toBeNull();
    expect(createReviewBodySchema.parse({ rating: 4, comment: '   ' }).comment).toBeNull();
  });

  it.each([0, 6, 4.5, -1, '5', null])('rejects rating %s', (rating) => {
    expect(createReviewBodySchema.safeParse({ rating }).success).toBe(false);
  });

  it('rejects a missing rating and a comment over the limit', () => {
    expect(createReviewBodySchema.safeParse({ comment: 'ভালো' }).success).toBe(false);
    const long = 'ক'.repeat(REVIEW_COMMENT_MAX_LENGTH + 1);
    expect(createReviewBodySchema.safeParse({ rating: 5, comment: long }).success).toBe(false);
    const max = 'ক'.repeat(REVIEW_COMMENT_MAX_LENGTH);
    expect(createReviewBodySchema.safeParse({ rating: 5, comment: max }).success).toBe(true);
  });
});

describe('reviewProblem', () => {
  it('allows a confirmed booking inside the window, including the last moment', () => {
    expect(reviewProblem({ status: 'CONFIRMED', confirmedAt }, confirmedAt)).toBeNull();
    const last = new Date(confirmedAt.getTime() + REVIEW_WINDOW_DAYS * DAY);
    expect(reviewProblem({ status: 'CONFIRMED', confirmedAt }, last)).toBeNull();
    expect(canReview({ status: 'CONFIRMED', confirmedAt: confirmedAt.toISOString() }, last)).toBe(
      true,
    );
  });

  it('closes the window after 30 days', () => {
    const late = new Date(confirmedAt.getTime() + REVIEW_WINDOW_DAYS * DAY + 1);
    expect(reviewProblem({ status: 'CONFIRMED', confirmedAt }, late)).toBe('WINDOW_CLOSED');
    expect(canReview({ status: 'CONFIRMED', confirmedAt }, late)).toBe(false);
  });

  it.each(['PENDING', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED', 'CANCELLED'])(
    'refuses a %s booking',
    (status) => {
      expect(reviewProblem({ status: status as 'PENDING', confirmedAt: null }, confirmedAt)).toBe(
        'NOT_CONFIRMED',
      );
    },
  );

  it('refuses a CONFIRMED booking without confirmedAt', () => {
    expect(reviewProblem({ status: 'CONFIRMED', confirmedAt: null }, confirmedAt)).toBe(
      'NOT_CONFIRMED',
    );
  });
});

describe('averageRating', () => {
  it('rounds to 2 decimals', () => {
    expect(averageRating(14, 3)).toBe(4.67);
    expect(averageRating(13, 3)).toBe(4.33);
    expect(averageRating(5, 1)).toBe(5);
    expect(averageRating(9, 2)).toBe(4.5);
  });

  it('is 0 with no reviews', () => {
    expect(averageRating(0, 0)).toBe(0);
  });
});

describe('reviewerFirstName', () => {
  it('keeps only the first word', () => {
    expect(reviewerFirstName('রহিমা খাতুন')).toBe('রহিমা');
    expect(reviewerFirstName('  মোঃ   আব্দুল করিম ')).toBe('মোঃ');
    expect(reviewerFirstName('Rahim')).toBe('Rahim');
  });

  it('returns null without a name', () => {
    expect(reviewerFirstName(null)).toBeNull();
    expect(reviewerFirstName(undefined)).toBeNull();
    expect(reviewerFirstName('   ')).toBeNull();
  });
});

describe('responses', () => {
  const createdAt = '2026-12-02T10:00:00.000Z';

  it('parse a review and a public review', () => {
    expect(
      reviewSchema.safeParse({
        id: ID,
        bookingId: ID,
        workerId: ID,
        rating: 5,
        comment: null,
        createdAt,
      }).success,
    ).toBe(true);
    expect(
      publicReviewSchema.safeParse({
        id: ID,
        rating: 4,
        comment: 'ভালো',
        customerName: 'রহিমা',
        createdAt,
      }).success,
    ).toBe(true);
  });

  it('carry the star breakdown in meta', () => {
    const response = {
      data: [],
      meta: {
        nextCursor: null,
        avgRating: 4.8,
        ratingCount: 5,
        breakdown: { '5': 4, '4': 1, '3': 0, '2': 0, '1': 0 },
      },
    };
    expect(workerReviewsResponseSchema.safeParse(response).success).toBe(true);
    const missingStar = { ...response, meta: { ...response.meta, breakdown: { '5': 4 } } };
    expect(workerReviewsResponseSchema.safeParse(missingStar).success).toBe(false);
  });

  it('paginate with the shared defaults', () => {
    expect(listWorkerReviewsQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(listWorkerReviewsQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});

describe('error codes', () => {
  it('are registered and have Bangla messages', () => {
    for (const code of Object.keys(REVIEW_ERROR_MESSAGES)) {
      expect(API_ERROR_CODES).toContain(code);
    }
    for (const code of Object.values(REVIEW_PROBLEM_ERROR_CODES)) {
      expect(REVIEW_ERROR_MESSAGES[code]).toBeTruthy();
    }
  });
});

describe('OpenAPI', () => {
  it('exposes the review schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/bookings/{id}/review',
      request: { body: { content: { 'application/json': { schema: createReviewBodySchema } } } },
      responses: {
        201: { description: 'Created', content: { 'application/json': { schema: reviewSchema } } },
      },
    });
    registry.registerPath({
      method: 'get',
      path: '/workers/{id}/reviews',
      request: { query: listWorkerReviewsQuerySchema },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: workerReviewsResponseSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'CreateReviewBody',
        'Review',
        'WorkerReviewsResponse',
        'PublicReview',
        'RatingBreakdown',
      ]),
    );
  });
});
