'use client';

import { FlaskConical, LayoutDashboard, ListOrdered, Settings, ShieldCheck } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccessBlockList } from '@/features/admin-access/components/access-block-list';
import { AccessSettingsCard } from '@/features/admin-access/components/access-settings';

import { SmsLogList } from './sms-logs';
import { SmsSettingsCard } from './sms-settings';
import { SmsSummaryCard } from './sms-summary';
import { SmsTestCard } from './sms-test';

const TABS = [
  { value: 'summary', label: 'সারাংশ', icon: LayoutDashboard },
  { value: 'settings', label: 'সেটিং', icon: Settings },
  { value: 'test', label: 'টেস্ট SMS', icon: FlaskConical },
  { value: 'logs', label: 'লগ', icon: ListOrdered },
  { value: 'guard', label: 'OTP সুরক্ষা', icon: ShieldCheck },
] as const;
type Tab = (typeof TABS)[number]['value'];

const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.value === value);

/** The SMS page in tabs; the open tab is in the URL (?tab=logs), so a reload keeps it. */
export function SmsTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const asked = useSearchParams().get('tab');
  const tab: Tab = isTab(asked) ? asked : 'summary';

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const params = new URLSearchParams({ tab: value });
        router.replace(value === 'summary' ? pathname : `${pathname}?${params}`, {
          scroll: false,
        });
      }}
    >
      <TabsList aria-label="SMS পেজের অংশ">
        {TABS.map(({ value, label, icon: Icon }) => (
          <TabsTrigger key={value} value={value}>
            <Icon aria-hidden />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="summary">
        <SmsSummaryCard />
      </TabsContent>
      <TabsContent value="settings">
        <SmsSettingsCard />
      </TabsContent>
      <TabsContent value="test">
        <SmsTestCard />
      </TabsContent>
      <TabsContent value="logs">
        <SmsLogList />
      </TabsContent>
      <TabsContent value="guard" className="flex flex-col gap-6">
        <AccessSettingsCard />
        <AccessBlockList />
      </TabsContent>
    </Tabs>
  );
}
