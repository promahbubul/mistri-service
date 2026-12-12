import Link from 'next/link';

import { Brand } from './brand';

const LINKS = [
  { href: '/workers', label: 'মিস্ত্রী খুঁজুন' },
  { href: '/shop', label: 'শপ' },
  { href: '/book', label: 'বুকিং দিন' },
  { href: '/become-worker', label: 'মিস্ত্রী হিসেবে যোগ দিন' },
  { href: '/contact', label: 'যোগাযোগ' },
  { href: '/privacy', label: 'গোপনীয়তা নীতি' },
  { href: '/terms', label: 'ব্যবহারের শর্ত' },
];

/** Foot of the public site. */
export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:justify-between">
        <div className="flex flex-col gap-2">
          <Brand />
          <p className="text-muted-foreground">ফুলবাড়িয়া, ময়মনসিংহ</p>
        </div>
        <nav aria-label="সাইটের পাতা">
          <ul className="grid grid-cols-2 gap-x-8">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-block py-2 underline-offset-4 hover:text-primary hover:underline"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
