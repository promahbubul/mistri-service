import { ClipboardCheck } from 'lucide-react-native';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { useMyWorkerProfile } from '@/features/worker-dashboard/hooks';
import { toApiError } from '@/lib/api-error';
import { useSession } from '@/lib/session';
import { colors, spacing } from '@/theme';
import { images } from '@/theme/images';

import { applyFormFromProfile, emptyApplyForm } from '../schemas';

import { WorkerApplyView } from './worker-apply-view';

/** A customer starts empty; a rejected worker starts from the old application. */
export function WorkerApplyScreen() {
  const { role } = useSession();
  if (role === 'CUSTOMER') return <WorkerApplyView initial={emptyApplyForm} />;
  return <ReapplyScreen />;
}

function ReapplyScreen() {
  const profile = useMyWorkerProfile();

  if (profile.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      </Screen>
    );
  }
  if (profile.isError) {
    return (
      <Screen>
        <ErrorState
          message={toApiError(profile.error).message}
          onRetry={() => void profile.refetch()}
          retrying={profile.isRefetching}
        />
      </Screen>
    );
  }
  if (profile.data.status !== 'REJECTED') {
    return (
      <Screen>
        <EmptyState
          illustration={images.status.applicationPending}
          icon={ClipboardCheck}
          title="আপনার আবেদন আগেই জমা হয়েছে"
          description="আবেদনের অবস্থা ড্যাশবোর্ডে দেখা যাবে।"
          actionLabel="ড্যাশবোর্ডে যান"
          onAction={() => router.replace('/dashboard')}
        />
      </Screen>
    );
  }
  return <WorkerApplyView initial={applyFormFromProfile(profile.data)} reapply />;
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
});
