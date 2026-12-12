'use client';

import { ErrorState } from '@/components/feedback/error-state';
import { useMyWorkerProfile } from '@/features/worker-apply/hooks';
import { toApiError } from '@/lib/api-error';

import { useWorkerDashboard } from '../hooks';

import { OverdueBanner } from './overdue-banner';
import { ProfileHeader } from './profile-header';
import { StatsGrid } from './stats-grid';
import { StatusNotice } from './status-notice';
import { WorkerMenu } from './worker-menu';

/** "আমার ড্যাশবোর্ড" (screenshot): profile, four numbers, overdue warning and the menu. */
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
      <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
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
            <div key={i} className="h-32 animate-pulse rounded-xl bg-muted" />
          ))}
          <span className="sr-only">হিসাব আনা হচ্ছে…</span>
        </div>
      )}
      <WorkerMenu approved={approved} dashboard={dashboard.data} />
    </>
  );
}
