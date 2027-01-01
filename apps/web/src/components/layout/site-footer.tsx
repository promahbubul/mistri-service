import { MapPin } from 'lucide-react';
import Link from 'next/link';

import { Brand } from './brand';

const GROUPS = [
  {
    title: 'সেবা',
    links: [
      { href: '/workers', label: 'মিস্ত্রী খুঁজুন' },
      { href: '/book', label: 'বুকিং দিন' },
      { href: '/shop', label: 'শপ' },
    ],
  },
  {
    title: 'মিস্ত্রীদের জন্য',
    links: [
      { href: '/become-worker', label: 'মিস্ত্রী হিসেবে যোগ দিন' },
      { href: '/login', label: 'লগইন' },
    ],
  },
  {
    title: 'সহায়তা',
    links: [
      { href: '/contact', label: 'যোগাযোগ' },
      { href: '/privacy', label: 'গোপনীয়তা নীতি' },
      { href: '/terms', label: 'ব্যবহারের শর্ত' },
      { href: '/policies', label: 'নীতিমালা' },
    ],
  },
] as const;

/** Foot of the public site. */
export function SiteFooter() {
  return (
    <footer className="mt-auto bg-brand-deep text-brand-deep-foreground">
      <div className="container-page grid gap-10 py-12 sm:py-14 lg:grid-cols-[1.2fr_2fr] lg:gap-16">
        <div className="flex flex-col items-start gap-4">
          <Brand size="lg" onDark />
          <p className="max-w-sm text-white/70">
            নির্মাণ জগতের নতুন সংযোগ, নতুন সম্ভাবনা এক ঠিকানায়। নির্মাণ এর পূর্ণাঙ্গ সমাধান।
          </p>
          <p className="flex items-center gap-2 text-sm text-white/70">
            <MapPin className="size-4 text-highlight" aria-hidden />
            ফুলবাড়ীয়া, ময়মনসিংহ
          </p>
        </div>
        <nav aria-label="সাইটের পাতা" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {GROUPS.map(({ title, links }) => (
            <div key={title} className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold tracking-wide text-white">{title}</h2>
              <ul className="flex flex-col gap-1">
                {links.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-block py-1.5 text-white/70 underline-offset-4 transition-colors hover:text-white hover:underline"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-5 text-center text-sm text-white/60">
          © মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া
        </p>
      </div>
    </footer>
  );
}
