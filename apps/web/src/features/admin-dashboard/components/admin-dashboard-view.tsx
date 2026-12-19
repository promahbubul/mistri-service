'use client';

import {
  canOpenAdminSection,
  STATS_CHART_DAYS,
  STATS_CHART_MONTHS,
  formatTaka,
  toBanglaDigits,
  type AdminStats,
} from '@/contracts';

import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatMonth, formatTime } from '@/lib/format';

import { shortDay, shortMonth } from '../chart';
import { useMe } from '@/features/auth/hooks';

import { useAdminStats } from '../hooks';

import { ChartCard, NamedBars, TimeBars, type Bar } from './charts';
import { RecentLists } from './recent-lists';
import { StatCards } from './stat-cards';

const DAYS_BETWEEN_LABELS = 7;

const count = (value: number) => `${toBanglaDigits(value)}টি`;
const plainCount = (value: number) => toBanglaDigits(value);
const sum = (bars: readonly Bar[]) => bars.reduce((total, bar) => total + bar.value, 0);

/** The admin's first page: what is waiting, how things stand, and the last weeks and months. */
export function AdminDashboardView() {
  const query = useAdminStats();
  const stats = query.data;
  // A manager runs the work, not the money (contracts/staff.ts).
  const money = canOpenAdminSection(useMe().data?.role, 'commissions');

  if (!stats) {
    return query.isError ? (
      <ErrorState
        message={toApiError(query.error).message}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    ) : (
      <div aria-busy className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
        ))}
        <span className="sr-only">হিসাব আনা হচ্ছে…</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {/* The numbers stay when a refresh fails; say that they are old. */}
      {query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          নতুন হিসাব আনা যায়নি। নিচের সংখ্যাগুলো {formatTime(stats.generatedAt)}-এর।
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {formatTime(stats.generatedAt)}-এর হিসাব, প্রতি মিনিটে নিজে থেকে হালনাগাদ হয়।
        </p>
      )}
      <StatCards cards={stats.cards} shop={stats.shop} money={money} />
      <RecentLists />
      <Charts charts={stats.charts} money={money} />
    </div>
  );
}

function Charts({ charts, money }: { charts: AdminStats['charts']; money: boolean }) {
  const days: Bar[] = charts.bookingsPerDay.map(({ date, count: value }, i, all) => ({
    key: date,
    label: formatDate(`${date}T00:00:00Z`),
    // Counted back from today, so today always has its label.
    axisLabel: (all.length - 1 - i) % DAYS_BETWEEN_LABELS === 0 ? shortDay(date) : undefined,
    value,
  }));
  const months: Bar[] = charts.commissionPerMonth.map(({ month, amount }) => ({
    key: month,
    label: formatMonth(month),
    axisLabel: shortMonth(month),
    value: amount,
  }));
  const skills: Bar[] = charts.bookingsBySkill.map(({ skill, count: value }) => ({
    key: String(skill.id),
    label: skill.nameBn,
    value,
  }));
  const dayCount = toBanglaDigits(STATS_CHART_DAYS);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <ChartCard
        title={`গত ${dayCount} দিনের বুকিং`}
        total={`মোট ${count(sum(days))}`}
        bars={days}
        format={count}
        columns={['দিন', 'বুকিং']}
        className="xl:col-span-2"
      >
        <TimeBars bars={days} format={plainCount} />
      </ChartCard>
      {money ? (
        <ChartCard
          title={`গত ${toBanglaDigits(STATS_CHART_MONTHS)} মাসের কমিশন`}
          total={`মোট ${formatTaka(sum(months))}`}
          bars={months}
          format={formatTaka}
          columns={['মাস', 'কমিশন']}
        >
          <TimeBars bars={months} format={formatTaka} unit={100} />
          <p className="text-sm text-muted-foreground">বকেয়া আর পরিশোধ করা, দুটো মিলিয়ে।</p>
        </ChartCard>
      ) : null}
      <ChartCard
        title="কোন কাজের বুকিং কত"
        total={`গত ${dayCount} দিনে`}
        bars={skills}
        format={count}
        columns={['কাজ', 'বুকিং']}
      >
        {skills.length > 0 ? (
          <NamedBars bars={skills} format={count} />
        ) : (
          <p className="py-6 text-center text-muted-foreground">এই সময়ে কোনো বুকিং হয়নি।</p>
        )}
      </ChartCard>
    </div>
  );
}
