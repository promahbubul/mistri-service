import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** The `Card`s directly inside lose their own box and are parted by a thin line. */
export const SHEET_SECTIONS =
  'divide-y [&>[data-slot=card]]:rounded-none [&>[data-slot=card]]:shadow-none sm:[&>[data-slot=card]]:[--card-spacing:--spacing(6)]';

/**
 * One white sheet for a detail page. The sections inside are ordinary `Card`s; here they lose
 * their own box and are parted by a thin line, so a page is not a pile of boxes.
 */
export function DetailSheet({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-xl bg-card shadow-soft',
        SHEET_SECTIONS,
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Main column and side column of a detail page; one under the other below `xl`. */
export function DetailColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <DetailSheet>{main}</DetailSheet>
      <DetailSheet>{side}</DetailSheet>
    </div>
  );
}
