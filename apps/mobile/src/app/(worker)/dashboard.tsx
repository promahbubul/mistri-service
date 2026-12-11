import { formatTaka, toBanglaDigits } from '@mistri/shared';
import { CalendarPlus, CircleCheckBig, HandCoins, Wallet } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Screen } from '@/components/ui/screen';
import { StatCard } from '@/components/ui/stat-card';
import { colors, spacing } from '@/theme';

/**
 * Layout preview only: every number is zero. K4 builds the real dashboard from
 * GET /workers/me/dashboard (with loading and error states).
 */
export default function WorkerDashboardScreen() {
  return (
    <Screen title="আমার ড্যাশবোর্ড">
      <Badge label="অফলাইন" tone="neutral" />
      <View style={styles.grid}>
        <StatCard
          label="নতুন বুকিং"
          value={toBanglaDigits(0)}
          icon={<CalendarPlus size={20} color={colors.primary} />}
        />
        <StatCard
          label="সম্পন্ন কাজ"
          value={toBanglaDigits(0)}
          icon={<CircleCheckBig size={20} color={colors.primary} />}
        />
        <StatCard
          label="মোট আয়"
          value={formatTaka(0)}
          icon={<Wallet size={20} color={colors.primary} />}
        />
        <StatCard
          label="কমিশন বকেয়া"
          value={formatTaka(0)}
          tone="danger"
          icon={<HandCoins size={20} color={colors.danger} />}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
