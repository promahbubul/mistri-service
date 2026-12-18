import { formatTaka, toBanglaDigits, type AdminStats } from '@/contracts';
import {
  BadgeCheck,
  CalendarClock,
  CalendarPlus,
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

import { StatTile } from '@/components/layout/stat-tile';
import { cn } from '@/lib/utils';

interface Stat {
  label: string;
  value: string;
  icon: LucideIcon;
  /** Only where the page opens on the things the number counts. */
  href?: string;
  waiting?: boolean;
}

/** First what waits for the staff, then how things stand. `money`: the commission tiles too. */
export function StatCards({
  cards,
  shop,
  money = true,
}: Pick<AdminStats, 'cards' | 'shop'> & { money?: boolean }) {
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
          ...(money
            ? [
                waiting(
                  'পরিশোধ যাচাই বাকি',
                  cards.pendingSettlements,
                  BadgeCheck,
                  '/admin/settlements',
                ),
              ]
            : []),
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
          ...(money
            ? [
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
              ]
            : []),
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
      <h2 className="text-base font-semibold">{title}</h2>
      <ul
        className={cn(
          // An odd last tile fills its row on phones; five tiles share one row on wide screens.
          'grid grid-cols-2 gap-3 [&>li:last-child:nth-child(odd)]:col-span-2',
          stats.length === 5
            ? 'sm:grid-cols-3 sm:[&>li:last-child:nth-child(odd)]:col-span-1 xl:grid-cols-5'
            : 'xl:grid-cols-4',
        )}
      >
        {stats.map((stat) => (
          <li key={stat.label}>
            <StatTile
              label={stat.label}
              value={stat.value}
              icon={stat.icon}
              href={stat.href}
              tone={stat.waiting ? 'waiting' : 'default'}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
