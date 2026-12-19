import { ArrowLeft, SearchX } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';

/** The way back to the list, then one record, or why it is not here. */
export function DetailPage<T>({
  back,
  query,
  missing,
  children,
}: {
  back: { href: string; label: string };
  query: {
    data: T | undefined;
    error: unknown;
    isError: boolean;
    isRefetching: boolean;
    refetch: () => unknown;
  };
  missing: string;
  children: (data: T) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Link
        href={back.href}
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {back.label}
      </Link>
      {query.data !== undefined ? (
        children(query.data)
      ) : query.isError ? (
        // A malformed id in the address is a 400 from the api.
        [400, 404].includes(toApiError(query.error).status) ? (
          <EmptyState icon={SearchX} title={missing} />
        ) : (
          <ErrorState
            message={toApiError(query.error).message}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        )
      ) : (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">তথ্য আনা হচ্ছে…</span>
        </div>
      )}
    </div>
  );
}
