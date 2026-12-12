import { BriefcaseBusiness, ChevronRight, ClipboardList, ReceiptText, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PagePlaceholder } from '@/components/layout/page-placeholder';
import { Card, CardContent } from '@/components/ui/card';

export const metadata: Metadata = { title: 'আমার ড্যাশবোর্ড' };

export default function WorkerDashboardPage() {
  return (
    <div className="flex flex-col gap-4">
      <PagePlaceholder
        title="আমার ড্যাশবোর্ড"
        description="মিস্ত্রীর নতুন বুকিং, সম্পন্ন কাজ, আয় আর কমিশন বকেয়া এখানে দেখা যাবে।"
      />
      <Card className="transition-colors hover:bg-muted/50">
        <CardContent>
          <Link href="/jobs" className="flex items-center gap-3 font-medium outline-none">
            <ClipboardList className="size-5 text-primary" aria-hidden />
            <span className="flex-1">আমার কাজ (বুকিং)</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </CardContent>
      </Card>
      <Card className="transition-colors hover:bg-muted/50">
        <CardContent>
          <Link href="/my-work" className="flex items-center gap-3 font-medium outline-none">
            <BriefcaseBusiness className="size-5 text-primary" aria-hidden />
            <span className="flex-1">আমার দক্ষতা ও কাজের ছবি</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </CardContent>
      </Card>
      <Card className="transition-colors hover:bg-muted/50">
        <CardContent>
          <Link href="/earnings" className="flex items-center gap-3 font-medium outline-none">
            <Wallet className="size-5 text-primary" aria-hidden />
            <span className="flex-1">আয় ও পেমেন্ট হিসাব</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </CardContent>
      </Card>
      <Card className="transition-colors hover:bg-muted/50">
        <CardContent>
          <Link href="/commissions" className="flex items-center gap-3 font-medium outline-none">
            <ReceiptText className="size-5 text-primary" aria-hidden />
            <span className="flex-1">কমিশন ও বকেয়া</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
