import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import logo from '../../../public/brand/logo.png';

/**
 * The logo, linking home. Its background is transparent; in dark mode it sits on a light pill so
 * the dark green letters stay readable.
 */
export function Brand({
  className,
  size = 'md',
  priority = false,
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  priority?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label="মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া, হোম"
      className={cn(
        'inline-flex shrink-0 items-center rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-white/95 dark:px-1.5 dark:py-0.5',
        className,
      )}
    >
      <Image
        src={logo}
        alt="মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া"
        priority={priority}
        sizes="(min-width: 1920px) 120px, 96px"
        className={cn(
          'w-auto',
          size === 'sm' && 'h-9',
          size === 'md' && 'h-11 sm:h-12 2xl:h-14',
          size === 'lg' && 'h-20 sm:h-24',
        )}
      />
    </Link>
  );
}
