import { Check } from 'lucide-react';

import { Brand } from '@/components/layout/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';

const POINTS = [
  'যাচাই করা মিস্ত্রী, রেটিং দেখে বাছুন',
  'বুকিংয়ের প্রতিটা ধাপ এক জায়গায়',
  'মিস্ত্রীদের জন্য কাজ, আয় আর কমিশনের হিসাব',
];

/** Login, register and password screens: the form, with a brand panel beside it on laptops. */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <aside className="hidden flex-col justify-between bg-brand-deep p-10 text-brand-deep-foreground lg:flex xl:p-14">
        <Brand size="lg" className="self-start bg-white/95 px-2 py-1" />
        <div className="flex max-w-md flex-col gap-6">
          <p className="text-3xl leading-snug font-bold tracking-tight">
            ফুলবাড়ীয়ার যাচাই করা মিস্ত্রী, এক জায়গায়।
          </p>
          <ul className="flex flex-col gap-3">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3 text-base opacity-90">
                <Check className="mt-1 size-4 shrink-0 text-highlight" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm opacity-70">© মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া</p>
      </aside>
      <main className="relative flex flex-col items-center justify-center gap-8 px-4 py-12 sm:px-8">
        <ThemeToggle className="absolute top-4 right-4" />
        <Brand size="lg" priority className="lg:hidden" />
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
