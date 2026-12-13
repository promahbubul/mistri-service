import { Phone } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { formatPhoneLocal, toBanglaDigits } from '@/lib/format';
import { SUPPORT_PHONE } from '@/lib/site-info';
import { cn } from '@/lib/utils';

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
