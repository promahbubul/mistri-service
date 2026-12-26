import type { Metadata } from 'next';

import { CommissionSettingsCard } from '@/features/admin-settings/components/commission-settings';
import { ContactSettingsCard } from '@/features/admin-settings/components/contact-settings';
import { PaymentAccountsCard } from '@/features/admin-settings/components/payment-accounts';
import { ShopSettingsCard } from '@/features/admin-settings/components/shop-settings';

export const metadata: Metadata = { title: 'সেটিং' };

export default function AdminSettingsPage() {
  return (
    <section className="flex w-full flex-col gap-4">
      <h1 className="text-2xl font-bold">সেটিং</h1>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <CommissionSettingsCard />
          <ShopSettingsCard />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <PaymentAccountsCard />
          <ContactSettingsCard />
        </div>
      </div>
    </section>
  );
}
