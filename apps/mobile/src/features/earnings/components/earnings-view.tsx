import { Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';
import { images } from '@/theme/images';

import { useEarnings } from '../hooks';
import { EARNINGS_PERIODS, EARNINGS_PERIOD_LABELS, type EarningsPeriod } from '../ranges';

import { EarningsSummary } from './earnings-summary';
import { MonthList } from './month-list';
import { PaymentList } from './payment-list';

/** "আয় ও পেমেন্ট হিসাব": choose a period, then the totals, the months and the payments sent. */
export function EarningsView() {
  const [period, setPeriod] = useState<EarningsPeriod>('THIS_MONTH');
  const earnings = useEarnings(period);
  const report = earnings.data;

  return (
    <Screen
      onRefresh={() => void earnings.refetch()}
      refreshing={earnings.isRefetching && !earnings.isError}
    >
      <BackButton fallback="/dashboard" />
      <Text variant="title" accessibilityRole="header">
        আয় ও পেমেন্ট হিসাব
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.periods}
        style={styles.periodBar}
      >
        {EARNINGS_PERIODS.map((value) => (
          <Chip
            key={value}
            label={EARNINGS_PERIOD_LABELS[value]}
            selected={period === value}
            onPress={() => setPeriod(value)}
          />
        ))}
      </ScrollView>
      {report ? (
        <>
          {report.summary.jobs > 0 ? (
            <>
              <EarningsSummary report={report} />
              {report.months.length > 1 ? <MonthList months={report.months} /> : null}
            </>
          ) : (
            <EmptyState
              illustration={images.empty.earnings}
              icon={Wallet}
              title="এই সময়ে কোনো আয় নেই"
              description="গ্রাহক কাজ নিশ্চিত করলে সেই কাজের আয় এখানে যোগ হবে।"
            />
          )}
          <PaymentList payments={report.payments} />
        </>
      ) : earnings.isError ? (
        <ErrorState
          message={toApiError(earnings.error).message}
          onRetry={() => void earnings.refetch()}
          retrying={earnings.isRefetching}
        />
      ) : (
        <ActivityIndicator
          style={styles.loading}
          color={colors.primary}
          accessibilityLabel="আয়ের হিসাব আনা হচ্ছে"
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  periodBar: { flexGrow: 0 },
  periods: { flexDirection: 'row', gap: spacing.sm },
  loading: { paddingVertical: spacing.xl },
});
