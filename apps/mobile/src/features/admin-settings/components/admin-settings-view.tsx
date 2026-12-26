import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { AccessSettingsCard } from '@/features/admin-access/components/access-settings-card';

import { ContactSettingsCard } from './contact-settings-card';
import { PaymentAccountsCard } from './payment-accounts-card';
import { CommissionSettingsCard, ShopSettingsCard } from './settings-forms';

/** The admin's "সেটিংস": commission and due limits, where workers pay, the shop's delivery, contact details, sign-up limits. */
export function AdminSettingsView() {
  return (
    <Screen>
      <BackButton fallback="/admin-more" />
      <Text variant="title">সেটিংস</Text>
      <CommissionSettingsCard />
      <PaymentAccountsCard />
      <ShopSettingsCard />
      <ContactSettingsCard />
      <AccessSettingsCard />
    </Screen>
  );
}
