'use client';

import { Clock, Mail, MapPin, MessageCircle, Phone, type LucideIcon } from 'lucide-react';

import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';
import { formatPhoneLocal, toBanglaDigits } from '@/lib/format';

import { useSupportContact } from '../hooks';

const localPhone = (phone: string | null) => phone && toBanglaDigits(formatPhoneLocal(phone));

/** The contact details an admin set in the settings (GET /support-contact). */
export function ContactDetails() {
  const contact = useSupportContact();
  if (contact.isPending) {
    return (
      <div aria-busy className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="h-20 animate-pulse rounded-xl bg-muted" />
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
  const { phone, whatsapp, email, address, hours } = contact.data;
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <Row icon={Phone} label="ফোন" value={localPhone(phone)} href={`tel:${phone}`} />
      {whatsapp ? (
        <Row
          icon={MessageCircle}
          label="WhatsApp"
          value={localPhone(whatsapp)}
          href={`https://wa.me/${whatsapp.slice(1)}`}
        />
      ) : null}
      <Row icon={Mail} label="ইমেইল" value={email} href={`mailto:${email}`} />
      <Row icon={Clock} label="কখন যোগাযোগ করবেন" value={hours} />
      <Row icon={MapPin} label="ঠিকানা" value={address} />
    </dl>
  );
}

/** `href` only counts when there is a value. */
function Row({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  href?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="break-words">
          {!value ? (
            <span className="text-muted-foreground">শীঘ্রই আসছে</span>
          ) : href ? (
            <a
              href={href}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {value}
            </a>
          ) : (
            <span className="font-semibold">{value}</span>
          )}
        </dd>
      </div>
    </div>
  );
}
