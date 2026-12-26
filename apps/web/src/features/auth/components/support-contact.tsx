'use client';

import { Phone } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { formatPhoneLocal, toBanglaDigits } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useSupportContact } from '../hooks';

/**
 * A call button for the support line the admin set (GET /support-contact), or a note while it is
 * not set.
 */
export function SupportContact() {
  const contact = useSupportContact();
  const phone = contact.data?.phone;
  if (!phone) {
    if (contact.isPending) return null;
    return <p className="text-sm text-muted-foreground">সাপোর্ট নম্বর শীঘ্রই দেওয়া হবে।</p>;
  }
  return (
    <a
      href={`tel:${phone}`}
      className={cn(buttonVariants({ variant: 'action', size: 'lg' }), 'h-11 w-full text-base')}
    >
      <Phone aria-hidden />
      সাপোর্টে কল করুন: {toBanglaDigits(formatPhoneLocal(phone))}
    </a>
  );
}
