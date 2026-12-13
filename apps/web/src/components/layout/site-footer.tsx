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
    ],
  },
] as const;

/** Foot of the public site. */
export function SiteFooter() {
  return (
    <footer className="relative mt-auto overflow-hidden border-t bg-surface">
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-brand-gradient" />
      <div className="container-page grid gap-10 py-12 sm:py-14 lg:grid-cols-[1.2fr_2fr] lg:gap-16">
        <div className="flex flex-col items-start gap-4">
          <Brand size="lg" />
          <p className="max-w-sm text-muted-foreground">
            আপনার কাজ, আমাদের দায়িত্ব। ফুলবাড়ীয়ার যাচাই করা মিস্ত্রী, এক জায়গায়।
          </p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="size-4 text-primary" aria-hidden />
            ফুলবাড়ীয়া, ময়মনসিংহ
          </p>
        </div>
        <nav aria-label="সাইটের পাতা" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {GROUPS.map(({ title, links }) => (
            <div key={title} className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold tracking-wide text-foreground">{title}</h2>
              <ul className="flex flex-col gap-1">
                {links.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-block py-1.5 text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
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
      <div className="border-t">
        <p className="container-page py-5 text-center text-sm text-muted-foreground">
          © মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া
        </p>
      </div>
    </footer>
  );
}
