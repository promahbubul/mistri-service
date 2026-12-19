'use client';

import { RATING_MAX, toBanglaDigits, type AdminReview } from '@/contracts';
import { Star } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, FilterSelect } from '@/components/data-table/filter-bar';
import { Pagination } from '@/components/data-table/pagination';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Stars } from '@/features/worker-search/components/stars';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { usePager, usePageSize } from '@/lib/pagination';

import type { AdminReviewFilter } from '../api';
import { useAdminReviews } from '../hooks';

import { reviewColumns } from './review-columns';
import { HideReviewButton, ReviewState } from './review-parts';

const NO_FILTER: AdminReviewFilter = {
  rating: undefined,
  hidden: undefined,
};
const RATINGS = Array.from({ length: RATING_MAX }, (_, i) => RATING_MAX - i).map(
  (n) => [n, `${toBanglaDigits(n)} তারা`] as const,
);
const STATES = [
  [false, 'দেখা যাচ্ছে'],
  [true, 'লুকানো'],
] as const;

/** The staff's "রিভিউ": what customers wrote about the workers; a bad one can be hidden. */
export function AdminReviewsView() {
  const [filter, setFilter] = useState(NO_FILTER);
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminReviews(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const reviews = pager.rows;
  const filtered = Object.values(filter).some((value) => value !== undefined);

  return (
    <div className="flex flex-col gap-4">
      <FilterBar onClear={filtered ? () => setFilter(NO_FILTER) : undefined}>
        <FilterSelect
          label="রেটিং"
          value={filter.rating}
          options={RATINGS}
          onChange={(rating) => setFilter({ ...filter, rating })}
        />
        <FilterSelect
          label="অবস্থা"
          value={filter.hidden}
          options={STATES}
          onChange={(hidden) => setFilter({ ...filter, hidden })}
        />
      </FilterBar>

      {list.isPending ? (
        <DataTableSkeleton />
      ) : list.isError && reviews.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title={filtered ? 'এমন কোনো রিভিউ নেই' : 'এখনো কোনো রিভিউ নেই'}
          description={filtered ? undefined : 'কাজ নিশ্চিত করার পরে গ্রাহক রেটিং দিলে এখানে দেখাবে।'}
        />
      ) : (
        <>
          <DataTable
            label="রিভিউ"
            columns={reviewColumns}
            data={reviews}
            getRowId={(review) => review.id}
            renderCard={(review) => <ReviewRow review={review} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One review as a card, for phones. */
function ReviewRow({ review }: { review: AdminReview }) {
  const { worker, customer } = review;
  return (
    <article className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-soft">
      <div className="flex items-center justify-between gap-2">
        <Stars rating={review.rating} />
        <ReviewState review={review} />
      </div>
      <p className="break-words whitespace-pre-line">
        {review.comment ?? <span className="text-muted-foreground">মন্তব্য নেই</span>}
      </p>
      <p className="text-sm text-muted-foreground">
        মিস্ত্রী{' '}
        <Link
          href={`/admin/workers/${worker.id}`}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {worker.name ?? 'নাম দেওয়া নেই'}
        </Link>{' '}
        · গ্রাহক{' '}
        <Link
          href={`/admin/customers/${customer.id}`}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {customer.name ?? 'নাম দেওয়া নেই'}
        </Link>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          <Link
            href={`/admin/bookings/${review.bookingId}`}
            className="text-primary underline-offset-4 hover:underline"
          >
            {review.bookingNo}
          </Link>{' '}
          · {formatDate(review.createdAt)}
        </p>
        <HideReviewButton review={review} />
      </div>
    </article>
  );
}
