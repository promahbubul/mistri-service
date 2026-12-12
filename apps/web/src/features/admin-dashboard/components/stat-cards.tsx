import { formatTaka, toBanglaDigits, type AdminStats } from '@mistri/shared';
import {
  BadgeCheck,
  CalendarClock,
  CalendarPlus,
  ChevronRight,
  Hammer,
  HandCoins,
  MessageSquareWarning,
  PackageMinus,
  ShoppingBag,
  Truck,
  UserRoundCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

interface Stat {
  label: string;
  value: string;
  icon: LucideIcon;
  /** Only where the page opens on the things the number counts. */
  href?: string;
  waiting?: boolean;
}

/** First what waits for the admin, then how things stand. */
export function StatCards({ cards, shop }: Pick<AdminStats, 'cards' | 'shop'>) {
  const waiting = (label: string, count: number, icon: LucideIcon, href: string): Stat => ({
    label,
    value: toBanglaDigits(count),
    icon,
    href,
    waiting: count > 0,
  });

  return (
    <>
      <StatGroup
        title="আপনার অপেক্ষায়"
        stats={[
          waiting('মিস্ত্রী দেওয়া বাকি', cards.pendingBookings, CalendarClock, '/admin/bookings'),
          waiting(
            'মিস্ত্রীর নতুন আবেদন',
            cards.pendingWorkerApplications,
            UserRoundCheck,
            '/admin/workers',
          ),
          waiting('পরিশোধ যাচাই বাকি', cards.pendingSettlements, BadgeCheck, '/admin/settlements'),
          waiting(
            'অভিযোগ মেটানো বাকি',
            cards.openComplaints,
            MessageSquareWarning,
            '/admin/complaints',
          ),
        ]}
      />
      <StatGroup
        title="এখনকার অবস্থা"
        stats={[
          {
            label: 'আজকের নতুন বুকিং',
            value: toBanglaDigits(cards.todayBookings),
            icon: CalendarPlus,
          },
          { label: 'চলমান কাজ', value: toBanglaDigits(cards.activeBookings), icon: Hammer },
          {
            label: 'মোট বকেয়া কমিশন',
            value: formatTaka(cards.commissionDueTotal),
            icon: HandCoins,
            href: '/admin/commissions',
          },
          {
            label: 'এই মাসে কমিশন আদায়',
            value: formatTaka(cards.commissionCollectedThisMonth),
            icon: Wallet,
          },
        ]}
      />
      {shop ? (
        <StatGroup
          title="শপ"
          stats={[
            waiting('নতুন অর্ডার', shop.pendingOrders, ShoppingBag, '/admin/orders'),
            // They are all new orders, so the same page shows them.
            waiting('অর্ডারের টাকা যাচাই বাকি', shop.pendingPayments, BadgeCheck, '/admin/orders'),
            { label: 'চলমান অর্ডার', value: toBanglaDigits(shop.activeOrders), icon: Truck },
            { label: 'এই মাসের বিক্রি', value: formatTaka(shop.salesThisMonth), icon: Wallet },
            {
              label: 'স্টক কম বা শেষ এমন পণ্য',
              value: toBanglaDigits(shop.lowStockProducts),
              icon: PackageMinus,
            },
          ]}
        />
      ) : null}
    </>
  );
}

function StatGroup({ title, stats }: { title: string; stats: readonly Stat[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <li key={stat.label}>
            <StatCard {...stat} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatCard({ label, value, icon: Icon, href, waiting = false }: Stat) {
  const className = cn(
    'flex h-full flex-col gap-1 rounded-xl border bg-card p-4',
    waiting && 'border-action',
  );
  const content = (
    <>
      <span className="flex items-center justify-between text-muted-foreground">
        <Icon className={cn('size-5', waiting && 'text-foreground')} aria-hidden />
        {href ? <ChevronRight className="size-4" aria-hidden /> : null}
      </span>
      <span className="text-2xl font-bold break-words">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </>
  );
  return href ? (
    <Link
      href={href}
      className={cn(
        className,
        'transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
      )}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
