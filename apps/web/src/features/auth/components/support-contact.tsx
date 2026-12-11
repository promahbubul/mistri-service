import { Phone } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { formatPhoneLocal, toBanglaDigits } from '@/lib/format';
import { cn } from '@/lib/utils';

/** E.164, e.g. +8801…; not decided yet, so it may be missing. */
const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE;

/** A call button for the support line, or a note while the number is not set. */
export function SupportContact() {
  if (!SUPPORT_PHONE) {
    return <p className="text-sm text-muted-foreground">সাপোর্ট নম্বর শীঘ্রই দেওয়া হবে।</p>;
  }
  return (
    <a
      href={`tel:${SUPPORT_PHONE}`}
      className={cn(buttonVariants({ variant: 'action', size: 'lg' }), 'h-11 w-full text-base')}
    >
      <Phone aria-hidden />
      সাপোর্টে কল করুন: {toBanglaDigits(formatPhoneLocal(SUPPORT_PHONE))}
    </a>
  );
}
