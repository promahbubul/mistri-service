import { AppBar } from '@/components/ui/app-bar';
import { Screen } from '@/components/ui/screen';
import { AccessSettingsCard } from '@/features/admin-access/components/access-settings-card';

import { ContactSettingsCard } from './contact-settings-card';
import { PaymentAccountsCard } from './payment-accounts-card';
import { CommissionSettingsCard, ShopSettingsCard } from './settings-forms';

/** The admin's "সেটিংস": commission and due limits, where workers pay, the shop's delivery, contact details, sign-up limits. */
export function AdminSettingsView() {
  return (
    <Screen>
      <AppBar fallback="/admin-more" title="সেটিংস" />
      <CommissionSettingsCard />
      <PaymentAccountsCard />
      <ShopSettingsCard />
      <ContactSettingsCard />
      <AccessSettingsCard />
    </Screen>
  );
}
