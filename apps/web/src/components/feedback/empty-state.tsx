import { Inbox, type LucideIcon } from 'lucide-react';
import Image, { type StaticImageData } from 'next/image';
import type { ReactNode } from 'react';

import noBookings from '../../../public/images/empty/no-bookings.png';
import noComplaints from '../../../public/images/empty/no-complaints.png';
import noJobs from '../../../public/images/empty/no-jobs.png';
import noNotifications from '../../../public/images/empty/no-notifications.png';
import noOrders from '../../../public/images/empty/no-orders.png';
import noProducts from '../../../public/images/empty/no-products.png';
import noResults from '../../../public/images/empty/no-results.png';

const ILLUSTRATIONS = {
  bookings: noBookings,
  complaints: noComplaints,
  jobs: noJobs,
  notifications: noNotifications,
  orders: noOrders,
  products: noProducts,
  results: noResults,
} satisfies Record<string, StaticImageData>;

export type EmptyIllustration = keyof typeof ILLUSTRATIONS;

/**
 * What a list shows when it has nothing in it. `illustration` (customer and worker screens) replaces
 * the small icon with a picture; admin tables keep the icon. `action` is an optional next step.
 */
export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  illustration,
  action,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  illustration?: EmptyIllustration;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      {illustration ? (
        <Image
          src={ILLUSTRATIONS[illustration]}
          alt=""
          loading="eager"
          sizes="160px"
          className="mb-1 h-auto w-36 sm:w-40"
        />
      ) : (
        <Icon className="size-10 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      )}
      <p className="font-semibold">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
