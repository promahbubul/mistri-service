import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';

import { PaymentAccountsCard } from './payment-accounts-card';
import { CommissionSettingsCard, ShopSettingsCard } from './settings-forms';

/** The admin's "সেটিংস": commission and due limits, where workers pay, and the shop's delivery. */
export function AdminSettingsView() {
  return (
    <Screen>
      <BackButton fallback="/admin-more" />
      <Text variant="title">সেটিংস</Text>
      <CommissionSettingsCard />
      <PaymentAccountsCard />
      <ShopSettingsCard />
    </Screen>
  );
}
