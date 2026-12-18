import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import logo from '../../../public/images/brand/logo.webp';

/** Height of the logo; the width follows the picture. */
const SIZES = {
  sm: 'h-11',
  md: 'h-12 sm:h-14',
  lg: 'h-14 sm:h-16',
} as const;

/**
 * The logo, linking home: the full picture (house, hammer, name and 24/7 clock). `onDark` is for
 * the dark green panels, where the green house would vanish: the logo sits on a light card there.
 */
export function Brand({
  className,
  size = 'md',
  priority = false,
  onDark = false,
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  priority?: boolean;
  onDark?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label="মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া, হোম"
      className={cn(
        'inline-flex shrink-0 items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        onDark && 'rounded-xl bg-white px-3 py-2 shadow-soft',
        className,
      )}
    >
      <Image
        src={logo}
        alt="মিস্ত্রী ২৪/৭"
        priority={priority}
        sizes="200px"
        className={cn('w-auto', SIZES[size])}
      />
    </Link>
  );
}
