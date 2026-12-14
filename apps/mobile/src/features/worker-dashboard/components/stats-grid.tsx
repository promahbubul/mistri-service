import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@/contracts';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { StatCard } from '@/components/ui/stat-card';
import { spacing } from '@/theme';
import { images } from '@/theme/images';

/**
 * The four numbers from the screenshot. Earnings are this Dhaka month, net of commission.
 * A card opens the screen behind its number.
 */
export function StatsGrid({ dashboard }: { dashboard: WorkerDashboard }) {
  const hasDue = dashboard.commission.dueTotal > 0;
  return (
    <View style={styles.grid}>
      <View style={styles.row}>
        <StatCard
          label="নতুন বুকিং"
          value={toBanglaDigits(dashboard.newBookings)}
          icon={<StatImage source={images.worker.newJobs} />}
          onPress={() => router.push('/jobs')}
        />
        <StatCard
          label="সম্পন্ন কাজ"
          value={toBanglaDigits(dashboard.completedJobs)}
          icon={<StatImage source={images.worker.activeJobs} />}
        />
      </View>
      <View style={styles.row}>
        <StatCard
          label="এই মাসের আয়"
          value={formatTaka(dashboard.thisMonthEarnings)}
          icon={<StatImage source={images.worker.earnings} />}
          onPress={() => router.push('/earnings')}
        />
        <StatCard
          label="কমিশন বকেয়া"
          value={formatTaka(dashboard.commission.dueTotal)}
          tone={hasDue ? 'danger' : 'primary'}
          icon={<StatImage source={images.worker.commissionDue} />}
          onPress={() => router.push('/commissions')}
        />
      </View>
    </View>
  );
}

function StatImage({ source }: { source: number }) {
  return <Image source={source} style={styles.image} contentFit="contain" />;
}

const styles = StyleSheet.create({
  image: { width: 34, height: 34 },
  grid: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
});
