import type { Metadata } from 'next';

import { SmsLogList } from '@/features/admin-sms/components/sms-logs';
import { SmsSettingsCard } from '@/features/admin-sms/components/sms-settings';
import { SmsSummaryCard } from '@/features/admin-sms/components/sms-summary';
import { SmsTestCard } from '@/features/admin-sms/components/sms-test';

export const metadata: Metadata = { title: 'SMS' };

export default function AdminSmsPage() {
  return (
    <section className="flex w-full max-w-4xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">SMS</h1>
        <p className="text-muted-foreground">
          OTP যে SMS সার্ভিসে যায় তার সেটিং, ব্যালেন্স আর প্রতিটি SMS-এর হিসাব।
        </p>
      </div>
      <SmsSummaryCard />
      <SmsSettingsCard />
      <SmsTestCard />
      <SmsLogList />
    </section>
  );
}
