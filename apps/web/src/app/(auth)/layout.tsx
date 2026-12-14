import { Check } from 'lucide-react';
import Image from 'next/image';

import { Brand } from '@/components/layout/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';

import sideImage from '../../../public/images/auth/side.webp';

const POINTS = [
  'যাচাই করা মিস্ত্রী, রেটিং দেখে বাছুন',
  'বুকিংয়ের প্রতিটা ধাপ এক জায়গায়',
  'মিস্ত্রীদের জন্য কাজ, আয় আর কমিশনের হিসাব',
];

/** Login, register and password screens: the form, with a brand panel beside it on laptops. */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-deep p-10 text-brand-deep-foreground lg:flex xl:p-14">
        <Image
          src={sideImage}
          alt=""
          fill
          placeholder="blur"
          sizes="45vw"
          className="object-cover"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-t from-brand-deep via-brand-deep/70 to-brand-deep/20"
        />
        <Brand size="lg" onDark className="relative self-start" />
        <div className="relative flex max-w-md flex-col gap-6">
          <p className="text-3xl leading-snug font-bold">ফুলবাড়ীয়ার যাচাই করা মিস্ত্রী, এক জায়গায়।</p>
          <ul className="flex flex-col gap-3">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3 text-base opacity-90">
                <Check className="mt-1 size-4 shrink-0 text-highlight" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm opacity-70">© মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া</p>
      </aside>
      <main className="relative flex flex-col items-center justify-center gap-8 px-4 py-12 sm:px-8">
        <ThemeToggle className="absolute top-4 right-4" />
        <Brand size="lg" priority className="lg:hidden" />
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
