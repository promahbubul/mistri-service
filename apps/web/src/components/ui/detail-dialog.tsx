'use client';

import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from './dialog';

/** The list's query parameter that holds the open item: `/admin/workers?view=<id>`. */
export const DETAIL_PARAM = 'view';

/** A link that opens one item of a list in its detail panel, on the same page. */
export const detailHref = (listPath: string, id: string) =>
  `${listPath}?${DETAIL_PARAM}=${encodeURIComponent(id)}`;

function DetailPanel({
  title,
  pageHref,
  children,
}: {
  title: string;
  /** The item's own page, for a new tab or a link to send. */
  pageHref: (id: string) => string;
  children: (id: string, close: () => void) => ReactNode;
}) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const id = params.get(DETAIL_PARAM);

  const close = () => {
    const next = new URLSearchParams(params);
    next.delete(DETAIL_PARAM);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent
        side="right"
        className="sm:max-w-2xl xl:max-w-3xl"
        aria-describedby={undefined}
      >
        <DialogHeader className="flex-row items-center gap-3">
          <DialogTitle className="min-w-0 flex-1 truncate">{title}</DialogTitle>
          {id ? (
            <Link
              href={pageHref(id)}
              target="_blank"
              className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <ExternalLink className="size-4" aria-hidden />
              <span className="hidden sm:inline">নতুন ট্যাবে</span>
              <span className="sr-only sm:hidden">নতুন ট্যাবে খুলুন</span>
            </Link>
          ) : null}
        </DialogHeader>
        <DialogBody className="bg-background">{id ? children(id, close) : null}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The detail of the item in `?view=`, in a panel over the list, so the staff never lose
 * their place. Lives in its own Suspense: reading the query must not hold up the list.
 */
export function DetailDialog(props: Parameters<typeof DetailPanel>[0]) {
  return (
    <Suspense fallback={null}>
      <DetailPanel {...props} />
    </Suspense>
  );
}
