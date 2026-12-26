import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { ContactDetails } from '@/features/auth/components/contact-details';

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
      <ContactDetails />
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
