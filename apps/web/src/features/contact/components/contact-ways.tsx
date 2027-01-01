'use client';

import { MapPin, MessageCircle, PenLine, Phone, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { ErrorState } from '@/components/feedback/error-state';
import { useSupportContact } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';
import { formatPhoneLocal, toBanglaDigits } from '@/lib/format';

const localPhone = (phone: string) => toBanglaDigits(formatPhoneLocal(phone));
const SOON = <span className="text-muted-foreground">শীঘ্রই আসছে</span>;

/** Call, WhatsApp, the form and the office. Numbers and address come from the admin's settings. */
export function ContactWays() {
  const contact = useSupportContact();
  if (contact.isPending) {
    return (
      <div aria-busy className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="h-44 animate-pulse rounded-xl bg-muted" />
        ))}
        <span className="sr-only">যোগাযোগের তথ্য আনা হচ্ছে…</span>
      </div>
    );
  }
  if (contact.isError) {
    return (
      <ErrorState
        message={toApiError(contact.error).message}
        onRetry={() => void contact.refetch()}
        retrying={contact.isRefetching}
      />
    );
  }
  const { phone, whatsapp, address } = contact.data;
  return (
    <ol className="grid gap-4 sm:grid-cols-2">
      <Way
        icon={Phone}
        title="একটি ফোন কলেই শুরু হোক কথা"
        text="আপনার প্রয়োজন সরাসরি আমাদের জানান। প্রয়োজনীয় তথ্য ও সহযোগিতার জন্য প্রতিনিধির সঙ্গে কথা বলুন।"
      >
        {phone ? <Action href={`tel:${phone}`}>{localPhone(phone)}</Action> : SOON}
      </Way>
      <Way
        icon={MessageCircle}
        title="WhatsApp-এ বিস্তারিত পাঠান"
        text="কাজের বিবরণ, পণ্যের ছবি, অর্ডারসংক্রান্ত তথ্য অথবা প্রয়োজনীয় ডকুমেন্ট পাঠিয়ে যোগাযোগ করুন।"
      >
        {whatsapp ? (
          <Action href={`https://wa.me/${whatsapp.slice(1)}`} external>
            {localPhone(whatsapp)}
          </Action>
        ) : (
          SOON
        )}
      </Way>
      <Way
        icon={PenLine}
        title="আপনার কথা লিখে জানান"
        text="অনলাইন ফর্মের মাধ্যমে প্রশ্ন, অভিযোগ, পরামর্শ অথবা ব্যবসায়িক প্রস্তাব পাঠান। আমরা বিষয়টি পর্যালোচনা করব।"
      >
        <Action href="#contact-form">ফর্ম পূরণ করুন</Action>
      </Way>
      <Way
        icon={MapPin}
        title="সরাসরি আমাদের অফিসে আসুন"
        text="সামনাসামনি আলোচনা করতে চাইলে আমাদের অফিসে চলে আসুন।"
      >
        {address ? <span className="font-semibold">{address}</span> : SOON}
      </Way>
    </ol>
  );
}

function Way({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-5">
      <span className="flex size-10 items-center justify-center rounded-full bg-primary/10">
        <Icon className="size-5 text-primary" aria-hidden />
      </span>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-muted-foreground">{text}</p>
      <div className="mt-auto pt-1">{children}</div>
    </li>
  );
}

function Action({
  href,
  external,
  children,
}: {
  href: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
    >
      {children}
    </a>
  );
}
