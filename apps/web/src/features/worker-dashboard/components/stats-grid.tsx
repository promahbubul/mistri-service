import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@/contracts';
import { CalendarPlus, CircleCheckBig, HandCoins, Wallet, type LucideIcon } from 'lucide-react';

import { StatTile } from '@/components/layout/stat-tile';

/**
 * The four numbers from the screenshot. Earnings are this Dhaka month, net of commission.
 * A card opens the page behind its number.
 */
export function StatsGrid({ dashboard }: { dashboard: WorkerDashboard }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <li>
        <StatTile
          label="নতুন বুকিং"
          value={toBanglaDigits(dashboard.newBookings)}
          icon={CalendarPlus}
          href="/jobs"
        />
      </li>
      <li>
        <StatTile
          label="সম্পন্ন কাজ"
          value={toBanglaDigits(dashboard.completedJobs)}
          icon={CircleCheckBig}
        />
      </li>
      <li>
        <StatTile
          label="এই মাসের আয়"
          value={formatTaka(dashboard.thisMonthEarnings)}
          icon={Wallet}
          href="/earnings"
        />
      </li>
      <li>
        <StatTile
          label="কমিশন বকেয়া"
          value={formatTaka(dashboard.commission.dueTotal)}
          icon={HandCoins}
          href="/commissions"
          tone={dashboard.commission.dueTotal > 0 ? 'danger' : 'default'}
        />
      </li>
    </ul>
  );
}
