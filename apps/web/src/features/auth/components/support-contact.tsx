'use client';

import { formatPhoneLocal } from '@/contracts';
import { Phone } from 'lucide-react';

import { useSupportContact } from '../hooks';

/** "Call us": shown when the OTP or reset limit is reached or the device is blocked. */
export function SupportContact() {
  const contact = useSupportContact();
  const phone = contact.data?.phone ?? null;
  return (
    <div role="status" className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-sm">
      <p>সাহায্যের জন্য আমাদের সাথে যোগাযোগ করুন।</p>
      {phone ? (
        <a
          href={`tel:${phone}`}
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground"
        >
          <Phone aria-hidden className="size-4" />
          {formatPhoneLocal(phone)}
        </a>
      ) : contact.isPending ? (
        <p className="text-muted-foreground">নম্বর আনা হচ্ছে…</p>
      ) : null}
    </div>
  );
}
