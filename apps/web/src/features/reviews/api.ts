import { dataResponse, reviewSchema, type CreateReviewData } from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const reviewsApi = {
  /** The customer rates the worker of a confirmed booking, once. */
  create: async (bookingId: string, { rating, comment }: CreateReviewData) =>
    (
      await apiRequest(
        {
          url: `/bookings/${encodeURIComponent(bookingId)}/review`,
          method: 'POST',
          // The api wants an empty comment left out, not null.
          data: { rating, comment: comment ?? undefined },
        },
        dataResponse(reviewSchema),
      )
    ).data,
};
