import { Star } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { colors, spacing } from '@/theme';

import { useWorkerReviews } from '../hooks';

import { RatingSummary } from './rating-summary';

/** "গ্রাহকের রিভিউ": the summary, then ten reviews at a time. */
export function WorkerReviews({ workerId }: { workerId: string }) {
  const reviews = useWorkerReviews(workerId);
  const items = reviews.data?.pages.flatMap((page) => page.data) ?? [];
  const meta = reviews.data?.pages[0]?.meta;

  return (
    <Card>
      <Text variant="heading">গ্রাহকের রিভিউ</Text>
      {reviews.isPending ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel="রিভিউ আনা হচ্ছে" />
      ) : reviews.isError ? (
        <ErrorState
          message={toApiError(reviews.error).message}
          onRetry={() => void reviews.refetch()}
        />
      ) : !meta || meta.ratingCount === 0 ? (
        <Text color="textMuted">এখনো কোনো রিভিউ নেই। এই মিস্ত্রী নতুন যোগ দিয়েছেন।</Text>
      ) : (
        <>
          <RatingSummary
            avgRating={meta.avgRating}
            ratingCount={meta.ratingCount}
            breakdown={meta.breakdown}
          />
          {items.map((review) => (
            <View key={review.id} style={styles.review}>
              <View style={styles.reviewHead}>
                <View style={styles.stars} accessibilityLabel={`${review.rating} তারা`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      size={14}
                      color={colors.action}
                      fill={n <= review.rating ? colors.action : 'transparent'}
                    />
                  ))}
                </View>
                <Text variant="caption" color="textMuted">
                  {review.customerName ?? 'একজন গ্রাহক'} · {formatDate(review.createdAt)}
                </Text>
              </View>
              {review.comment ? <Text>{review.comment}</Text> : null}
            </View>
          ))}
          {reviews.hasNextPage ? (
            <Button
              title="আরও রিভিউ দেখুন"
              variant="ghost"
              fullWidth
              loading={reviews.isFetchingNextPage}
              onPress={() => void reviews.fetchNextPage()}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  review: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  reviewHead: { gap: 2 },
  stars: { flexDirection: 'row', gap: 1 },
});
