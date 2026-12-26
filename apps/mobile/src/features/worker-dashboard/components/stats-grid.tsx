import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@/contracts';
import { router } from 'expo-router';
import { BellRing, CircleCheck, HandCoins, Wallet } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { StatCard } from '@/components/ui/stat-card';
import { colors, spacing } from '@/theme';

const ICON = 20;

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
          icon={<BellRing size={ICON} color={colors.primary} />}
          onPress={() => router.push('/jobs')}
        />
        <StatCard
          label="সম্পন্ন কাজ"
          value={toBanglaDigits(dashboard.completedJobs)}
          icon={<CircleCheck size={ICON} color={colors.primary} />}
        />
      </View>
      <View style={styles.row}>
        <StatCard
          label="এই মাসের আয়"
          value={formatTaka(dashboard.thisMonthEarnings)}
          icon={<Wallet size={ICON} color={colors.primary} />}
          onPress={() => router.push('/earnings')}
        />
        <StatCard
          label="কমিশন বকেয়া"
          value={formatTaka(dashboard.commission.dueTotal)}
          tone={hasDue ? 'danger' : 'primary'}
          icon={<HandCoins size={ICON} color={hasDue ? colors.danger : colors.primary} />}
          onPress={() => router.push('/commissions')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
});
