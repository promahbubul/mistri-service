import { AppBar } from '@/components/ui/app-bar';
import { Screen } from '@/components/ui/screen';

import { useSmsSummary } from '../hooks';

import { SmsSettingsCard } from './sms-settings-card';
import { SmsSummaryCard } from './sms-summary-card';
import { SmsTestCard } from './sms-test-card';

/** The admin's "SMS": the balance and cost, the gateway's key, and one test SMS. */
export function AdminSmsView() {
  const summary = useSmsSummary();
  return (
    <Screen
      edges={['top', 'bottom']}
      onRefresh={() => void summary.refetch()}
      refreshing={summary.isRefetching}
    >
      <AppBar fallback="/admin-more" title="SMS" />
      <SmsSummaryCard query={summary} />
      <SmsSettingsCard />
      <SmsTestCard />
    </Screen>
  );
}
