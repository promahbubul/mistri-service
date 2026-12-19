import { formatTaka, toBanglaDigits, type SmsSummary } from '@/contracts';
import type { UseQueryResult } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';

import { LoadedCard } from '@/components/loaded-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { colors, spacing } from '@/theme';

const PERIODS = [
  ['today', 'আজ'],
  ['last7Days', 'গত ৭ দিন'],
  ['last30Days', 'গত ৩০ দিন'],
] as const;

/** What needs the admin's attention, or null when all is well. */
function warning(summary: SmsSummary): string | null {
  if (!summary.enabled) {
    return 'SMS বন্ধ, তাই সবার জন্য ডিফল্ট OTP চলছে। লাইভে চালানোর আগে নিচে BulkSMSBD চালু করুন।';
  }
  if (summary.balanceError) {
    return 'BulkSMSBD থেকে ব্যালেন্স আনা যায়নি। API key আর তাদের IP Whitelist দেখুন।';
  }
  if (summary.lowBalance) {
    return `ব্যালেন্স ${formatTaka(summary.lowBalanceAt)}-এর কম। শেষ হলে OTP যাবে না, এখনই রিচার্জ করুন।`;
  }
  return null;
}

/** Balance, on or off, and what the SMS cost. */
export function SmsSummaryCard({ query }: { query: UseQueryResult<SmsSummary> }) {
  return <LoadedCard query={query}>{(summary) => <Summary summary={summary} />}</LoadedCard>;
}

function Summary({ summary }: { summary: SmsSummary }) {
  const message = warning(summary);
  return (
    <Card>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="caption" color="textMuted">
            BulkSMSBD ব্যালেন্স
          </Text>
          <Text variant="title" color={summary.lowBalance ? 'danger' : 'text'}>
            {summary.balance === null ? '—' : formatTaka(summary.balance)}
          </Text>
        </View>
        <Badge
          label={summary.enabled ? 'SMS চালু' : 'SMS বন্ধ'}
          tone={summary.enabled ? 'success' : 'danger'}
        />
      </View>
      {message ? <Text color="danger">{message}</Text> : null}
      {PERIODS.map(([key, label]) => (
        <DetailRow
          key={key}
          label={label}
          value={`পাঠানো ${toBanglaDigits(summary[key].sent)} · ব্যর্থ ${toBanglaDigits(summary[key].failed)} · খরচ ${formatTaka(summary[key].cost)}`}
        />
      ))}
      <Button
        title="রিচার্জ করুন"
        variant="outline"
        fullWidth
        icon={<ExternalLink size={16} color={colors.text} />}
        onPress={() => void Linking.openURL(summary.rechargeUrl)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
});
