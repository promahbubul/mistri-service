import type { Metadata } from 'next';

import { CommissionSettingsCard } from '@/features/admin-settings/components/commission-settings';
import { PaymentAccountsCard } from '@/features/admin-settings/components/payment-accounts';
import { ShopSettingsCard } from '@/features/admin-settings/components/shop-settings';

export const metadata: Metadata = { title: 'সেটিং' };

export default function AdminSettingsPage() {
  return (
    <section className="flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">সেটিং</h1>
      <CommissionSettingsCard />
      <PaymentAccountsCard />
      <ShopSettingsCard />
    </section>
  );
}
