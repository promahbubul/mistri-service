import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@mistri/shared';
import { CalendarPlus, CircleCheckBig, HandCoins, Wallet, type LucideIcon } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

/**
 * The four numbers from the screenshot. Earnings are this Dhaka month, net of commission.
 * A card opens the page behind its number.
 */
export function StatsGrid({ dashboard }: { dashboard: WorkerDashboard }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatCard
        label="নতুন বুকিং"
        value={toBanglaDigits(dashboard.newBookings)}
        icon={CalendarPlus}
        href="/jobs"
      />
      <StatCard
        label="সম্পন্ন কাজ"
        value={toBanglaDigits(dashboard.completedJobs)}
        icon={CircleCheckBig}
      />
      <StatCard
        label="এই মাসের আয়"
        value={formatTaka(dashboard.thisMonthEarnings)}
        icon={Wallet}
        href="/earnings"
      />
      <StatCard
        label="কমিশন বকেয়া"
        value={formatTaka(dashboard.commission.dueTotal)}
        icon={HandCoins}
        href="/commissions"
        danger={dashboard.commission.dueTotal > 0}
      />
    </ul>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  href,
  danger = false,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  href?: string;
  danger?: boolean;
}) {
  const box = 'flex h-full flex-col gap-1 rounded-xl border bg-card p-4';
  const content = (
    <>
      <span
        className={cn(
          'mb-1 flex size-9 items-center justify-center rounded-lg',
          danger ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <span className={cn('text-2xl font-bold break-words', danger && 'text-destructive')}>
        {value}
      </span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </>
  );
  return (
    <li>
      {href ? (
        <Link
          href={href}
          aria-label={`${label}: ${value}`}
          className={cn(
            box,
            'transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={box}>{content}</div>
      )}
    </li>
  );
}
