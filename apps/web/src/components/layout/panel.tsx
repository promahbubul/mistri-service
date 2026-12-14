import Link from 'next/link';
import type { ReactNode } from 'react';

/** A titled box on a dashboard, with an optional "সব দেখুন" link to the full list. */
export function Panel({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-lg border bg-card shadow-soft">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <h2 className="font-semibold">{title}</h2>
        {href ? (
          <Link
            href={href}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            সব দেখুন
          </Link>
        ) : null}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}
