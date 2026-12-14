import { Clock, Mail, MapPin, Phone, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { formatPhoneLocal, toBanglaDigits } from '@/lib/format';
import { OFFICE_ADDRESS, SUPPORT_EMAIL, SUPPORT_HOURS, SUPPORT_PHONE } from '@/lib/site-info';

import contactImage from '../../../../public/images/pages/contact.webp';

export const metadata: Metadata = {
  title: 'যোগাযোগ',
  description: 'বুকিং, অ্যাকাউন্ট বা মিস্ত্রী হিসেবে যোগ দেওয়া নিয়ে মিস্ত্রী ২৪/৭-এর সাথে যোগাযোগ করুন।',
};

const HELP = [
  {
    title: 'পাসওয়ার্ড ভুলে গেছেন?',
    text: 'যে নম্বরে অ্যাকাউন্ট খুলেছেন, সেই নম্বর থেকে ফোন করুন।',
    href: '/forgot-password',
    link: 'কী করতে হবে দেখুন',
  },
  {
    title: 'কাজে বা বিলে সমস্যা?',
    text: 'বুকিংয়ের পাতা থেকে অভিযোগ করুন। তাতে কাজের সব তথ্য আমাদের সামনে থাকে।',
    href: '/bookings',
    link: 'আমার বুকিং',
  },
  {
    title: 'অ্যাকাউন্ট মুছতে চান?',
    text: 'যে নম্বরে অ্যাকাউন্ট, সেই নম্বর থেকে আমাদের জানান। কোন তথ্য থেকে যায়, নীতিতে লেখা আছে।',
    href: '/privacy',
    link: 'গোপনীয়তা নীতি',
  },
];

export default function ContactPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <div className="grid items-center gap-6 sm:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold">যোগাযোগ</h1>
          <p className="text-muted-foreground">
            বুকিং, অ্যাকাউন্ট বা মিস্ত্রী হিসেবে যোগ দেওয়া নিয়ে কিছু জানার থাকলে আমাদের জানান।
          </p>
        </div>
        <Image
          src={contactImage}
          alt="সাপোর্টের একজন কর্মী ফোনে গ্রাহকের সাথে কথা বলছেন"
          priority
          placeholder="blur"
          sizes="(min-width: 640px) 380px, 100vw"
          className="aspect-[3/2] w-full rounded-lg object-cover"
        />
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <Row
          icon={Phone}
          label="ফোন"
          value={SUPPORT_PHONE && toBanglaDigits(formatPhoneLocal(SUPPORT_PHONE))}
          href={`tel:${SUPPORT_PHONE}`}
        />
        <Row icon={Mail} label="ইমেইল" value={SUPPORT_EMAIL} href={`mailto:${SUPPORT_EMAIL}`} />
        <Row icon={Clock} label="কখন ফোন করবেন" value={SUPPORT_HOURS} />
        <Row icon={MapPin} label="ঠিকানা" value={OFFICE_ADDRESS} />
      </dl>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">ফোন করার আগে</h2>
        <ul className="flex flex-col gap-4">
          {HELP.map(({ title, text, href, link }) => (
            <li key={href} className="flex flex-col items-start">
              <h3 className="font-semibold">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
              <Link
                href={href}
                className="py-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                {link}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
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
  value: string | undefined;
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
