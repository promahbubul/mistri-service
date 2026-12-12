import type { MyWorkerProfile } from '@mistri/shared';
import { Clock, ShieldAlert } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SupportContact } from '@/features/auth/components/support-contact';

const NOTICES: Record<
  Exclude<MyWorkerProfile['status'], 'APPROVED'>,
  { title: string; body: string }
> = {
  PENDING_VERIFICATION: {
    title: 'আপনার আবেদন যাচাই হচ্ছে',
    body: 'অ্যাডমিন আপনার NID আর তথ্য দেখে অনুমোদন দিলে এখানে কাজ, আয় আর কমিশনের হিসাব দেখা যাবে।',
  },
  REJECTED: {
    title: 'আপনার আবেদন গ্রহণ করা হয়নি',
    body: 'নিচের কারণ দেখে তথ্য ঠিক করে আবার আবেদন করতে পারবেন।',
  },
  SUSPENDED: {
    title: 'অ্যাকাউন্ট সাময়িক নিষ্ক্রিয়',
    body: 'এই সময়ে নতুন কাজ আসবে না। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।',
  },
  BLOCKED: {
    title: 'অ্যাকাউন্ট ব্লক করা হয়েছে',
    body: 'বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।',
  },
};

/** Shown instead of the numbers until the worker is approved (the API refuses the dashboard). */
export function StatusNotice({ profile }: { profile: MyWorkerProfile }) {
  if (profile.status === 'APPROVED') return null;
  const notice = NOTICES[profile.status];
  const waiting = profile.status === 'PENDING_VERIFICATION';
  const Icon = waiting ? Clock : ShieldAlert;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Icon
            className={waiting ? 'size-5 text-action' : 'size-5 text-destructive'}
            aria-hidden
          />
          {notice.title}
        </h2>
        <p className="text-muted-foreground">{notice.body}</p>
        {profile.status === 'REJECTED' ? (
          <>
            {profile.rejectionReason ? <p>কারণ: {profile.rejectionReason}</p> : null}
            <Button asChild variant="action" size="lg" className="h-11 w-full px-5 sm:w-fit">
              <Link href="/become-worker">তথ্য ঠিক করে আবার আবেদন করুন</Link>
            </Button>
          </>
        ) : null}
        {waiting ? null : <SupportContact />}
      </CardContent>
    </Card>
  );
}
