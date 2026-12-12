'use client';

import type { CreateReviewData, Review } from '@mistri/shared';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { reviewsApi } from './api';

/** ALREADY_GIVEN: the api said so, but it does not send the review itself. */
export type GivenReview = Pick<Review, 'rating' | 'comment'> | 'ALREADY_GIVEN';

const givenKey = (bookingId: string) => ['reviews', 'given', bookingId] as const;

/**
 * The review given for this booking since the page was loaded. The api has no way to ask for an
 * older one: the form shows again, and sending it answers "already given".
 */
export function useGivenReview(bookingId: string) {
  return useQuery<GivenReview>({
    queryKey: givenKey(bookingId),
    queryFn: skipToken,
    gcTime: Infinity,
  }).data;
}

export function useCreateReview(bookingId: string) {
  const queryClient = useQueryClient();
  const given = (review: GivenReview) => queryClient.setQueryData(givenKey(bookingId), review);
  return useMutation({
    mutationFn: (review: CreateReviewData) => reviewsApi.create(bookingId, review),
    onSuccess: (review) => {
      given(review);
      // The worker's average and reviews, wherever they were opened.
      void queryClient.invalidateQueries({ queryKey: ['workers'] });
    },
    onError: (error) => {
      if (toApiError(error).code === 'REVIEW_ALREADY_EXISTS') given('ALREADY_GIVEN');
    },
  });
}
