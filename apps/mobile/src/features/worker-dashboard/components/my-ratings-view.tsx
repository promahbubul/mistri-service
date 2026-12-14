import { Star } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { WorkerReviews } from '@/features/worker-search/components/worker-reviews';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useMyWorkerProfile } from '../hooks';

/** "গ্রাহকের রেটিং": the worker's own reviews, as customers see them on the public profile. */
export function MyRatingsView() {
  const profile = useMyWorkerProfile();
  return (
    <Screen edges={['top', 'bottom']}>
      <BackButton fallback="/dashboard" />
      <Text variant="title" accessibilityRole="header">
        গ্রাহকের রেটিং
      </Text>
      {profile.isPending ? (
        <ActivityIndicator
          style={styles.loading}
          color={colors.primary}
          accessibilityLabel="রেটিং আনা হচ্ছে"
        />
      ) : !profile.data ? (
        <ErrorState
          message={toApiError(profile.error).message}
          onRetry={() => void profile.refetch()}
          retrying={profile.isRefetching}
        />
      ) : profile.data.status === 'APPROVED' && profile.data.ratingCount > 0 ? (
        <WorkerReviews workerId={profile.data.id} />
      ) : (
        <EmptyState
          icon={Star}
          title="এখনো কোনো রেটিং নেই"
          description="কাজ শেষ হলে গ্রাহক রেটিং দিতে পারবেন, সেটা এখানে দেখাবে।"
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ loading: { paddingVertical: spacing.xl } });
