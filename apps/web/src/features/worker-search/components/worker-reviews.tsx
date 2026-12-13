'use client';

import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';

import { useWorkerReviews } from '../hooks';

import { RatingSummary } from './rating-summary';
import { Stars } from './stars';

/** "গ্রাহকের রিভিউ": the summary, then ten reviews at a time. */
export function WorkerReviews({ workerId }: { workerId: string }) {
  const reviews = useWorkerReviews(workerId);
  const items = reviews.data?.pages.flatMap((page) => page.data) ?? [];
  const meta = reviews.data?.pages[0]?.meta;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>গ্রাহকের রিভিউ</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {reviews.isPending ? (
          <div aria-busy className="h-24 animate-pulse rounded-lg bg-muted" />
        ) : reviews.isError ? (
          <ErrorState
            message={toApiError(reviews.error).message}
            onRetry={() => void reviews.refetch()}
          />
        ) : !meta || meta.ratingCount === 0 ? (
          <p className="text-muted-foreground">এখনো কোনো রিভিউ নেই। এই মিস্ত্রী নতুন যোগ দিয়েছেন।</p>
        ) : (
          <>
            <RatingSummary
              avgRating={meta.avgRating}
              ratingCount={meta.ratingCount}
              breakdown={meta.breakdown}
            />
            <ul className="flex flex-col divide-y">
              {items.map((review) => (
                <li key={review.id} className="flex flex-col gap-1 py-3">
                  <Stars rating={review.rating} />
                  <span className="text-xs text-muted-foreground">
                    {review.customerName ?? 'একজন গ্রাহক'} · {formatDate(review.createdAt)}
                  </span>
                  {review.comment ? <p>{review.comment}</p> : null}
                </li>
              ))}
            </ul>
            {reviews.hasNextPage ? (
              <Button
                variant="ghost"
                className="self-center"
                disabled={reviews.isFetchingNextPage}
                onClick={() => void reviews.fetchNextPage()}
              >
                {reviews.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও রিভিউ দেখুন'}
              </Button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
