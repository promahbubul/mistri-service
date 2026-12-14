'use client';

import { ClipboardList } from 'lucide-react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Panel } from '@/components/layout/panel';
import { BookingCard } from '@/features/bookings/components/booking-list';
import { useBookingList } from '@/features/bookings/hooks';
import { useMyWorkerProfile } from '@/features/worker-apply/hooks';
import { toApiError } from '@/lib/api-error';

import { useWorkerDashboard } from '../hooks';

import { OverdueBanner } from './overdue-banner';
import { ProfileHeader } from './profile-header';
import { StatsGrid } from './stats-grid';
import { StatusNotice } from './status-notice';

const JOBS_SHOWN = 4;

/** "আমার ড্যাশবোর্ড": profile, the four numbers, an overdue warning and the jobs under way. */
export function WorkerDashboardView() {
  const profile = useMyWorkerProfile(true);
  const approved = profile.data?.status === 'APPROVED';
  const dashboard = useWorkerDashboard(approved);

  if (!profile.data) {
    return profile.isError ? (
      <ErrorState
        message={toApiError(profile.error).message}
        onRetry={() => void profile.refetch()}
        retrying={profile.isRefetching}
      />
    ) : (
      <div aria-busy className="h-72 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">ড্যাশবোর্ড আনা হচ্ছে…</span>
      </div>
    );
  }

  return (
    <>
      <ProfileHeader profile={profile.data} />
      <StatusNotice profile={profile.data} />
      {!approved ? null : dashboard.data ? (
        // Polled: when one refresh fails, the last numbers stay on screen.
        <>
          <OverdueBanner commission={dashboard.data.commission} />
          <StatsGrid dashboard={dashboard.data} />
        </>
      ) : dashboard.isError ? (
        <ErrorState
          message={toApiError(dashboard.error).message}
          onRetry={() => void dashboard.refetch()}
          retrying={dashboard.isRefetching}
        />
      ) : (
        <div aria-busy className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-lg bg-muted" />
          ))}
          <span className="sr-only">হিসাব আনা হচ্ছে…</span>
        </div>
      )}
      {approved ? <ActiveJobs /> : null}
    </>
  );
}

function ActiveJobs() {
  const list = useBookingList('active');
  const jobs = list.data?.pages[0]?.data.slice(0, JOBS_SHOWN) ?? [];

  return (
    <Panel title="চলমান কাজ" href="/jobs">
      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <li key={i} className="h-36 animate-pulse rounded-lg bg-muted" />
          ))}
          <li className="sr-only">কাজ আনা হচ্ছে…</li>
        </ul>
      ) : list.isError ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          illustration="jobs"
          title="এখন কোনো চলমান কাজ নেই"
          description="অনলাইন থাকলে অ্যাডমিন আপনাকে নতুন কাজ দিতে পারবেন।"
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {jobs.map((booking) => (
            <li key={booking.id}>
              <BookingCard booking={booking} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
