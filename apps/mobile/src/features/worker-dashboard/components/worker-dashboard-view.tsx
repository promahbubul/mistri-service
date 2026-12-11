import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useMyWorkerProfile, useSetAvailability, useWorkerDashboard } from '../hooks';

import { OverdueBanner } from './overdue-banner';
import { ProfileHeader } from './profile-header';
import { StatsGrid } from './stats-grid';
import { StatusNotice } from './status-notice';
import { WorkerMenu } from './worker-menu';

/** "আমার ড্যাশবোর্ড" (screenshot): profile, four numbers, overdue warning and the menu. */
export function WorkerDashboardView() {
  const profile = useMyWorkerProfile();
  const approved = profile.data?.status === 'APPROVED';
  const dashboard = useWorkerDashboard(approved);
  const setAvailability = useSetAvailability();

  const refreshing = (profile.isRefetching || dashboard.isRefetching) && !profile.isLoading;
  const refresh = () => {
    void profile.refetch();
    if (approved) void dashboard.refetch();
  };

  if (profile.isPending) return <Loading />;
  if (profile.isError) {
    return (
      <Screen scroll={false}>
        <ErrorState
          message={toApiError(profile.error).message}
          onRetry={() => void profile.refetch()}
          retrying={profile.isRefetching}
        />
      </Screen>
    );
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ProfileHeader
        profile={profile.data}
        onAvailabilityChange={(online) => setAvailability.mutate(online ? 'ONLINE' : 'OFFLINE')}
        availabilityError={
          setAvailability.isError ? toApiError(setAvailability.error).message : null
        }
      />
      <StatusNotice profile={profile.data} />
      {approved ? (
        dashboard.isPending ? (
          <View style={styles.inline}>
            <ActivityIndicator color={colors.primary} accessibilityLabel="হিসাব আনা হচ্ছে" />
          </View>
        ) : dashboard.isError ? (
          <ErrorState
            message={toApiError(dashboard.error).message}
            onRetry={() => void dashboard.refetch()}
            retrying={dashboard.isRefetching}
          />
        ) : (
          <>
            <OverdueBanner commission={dashboard.data.commission} />
            <StatsGrid dashboard={dashboard.data} />
          </>
        )
      ) : null}
      <WorkerMenu dashboard={dashboard.data} />
    </Screen>
  );
}

function Loading() {
  return (
    <Screen scroll={false}>
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="লোড হচ্ছে" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  inline: { paddingVertical: spacing.xl, alignItems: 'center' },
});
