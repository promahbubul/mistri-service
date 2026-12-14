import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import mark from '../../../public/images/brand/logo-mark.png';
import markWhite from '../../../public/images/brand/logo-mark-white.png';

const SIZES = {
  sm: { mark: 'size-8', name: 'text-xl' },
  md: { mark: 'size-9 sm:size-10', name: 'text-xl sm:text-2xl' },
  lg: { mark: 'size-12', name: 'text-2xl sm:text-3xl' },
} as const;

/**
 * The logo, linking home: the house-and-hammer mark with the name beside it. `onDark` is for green
 * panels, where the mark turns white; in dark mode the white mark is used everywhere.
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
  const s = SIZES[size];
  return (
    <Link
      href="/"
      aria-label="মিস্ত্রী ২৪/৭ ফুলবাড়ীয়া, হোম"
      className={cn(
        'inline-flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
    >
      {onDark ? (
        <Image src={markWhite} alt="" priority={priority} sizes="56px" className={s.mark} />
      ) : (
        <>
          <Image
            src={mark}
            alt=""
            priority={priority}
            sizes="56px"
            className={cn(s.mark, 'dark:hidden')}
          />
          <Image
            src={markWhite}
            alt=""
            priority={priority}
            sizes="56px"
            className={cn(s.mark, 'hidden dark:block')}
          />
        </>
      )}
      <span
        className={cn(
          'font-heading leading-none font-bold',
          s.name,
          onDark ? 'text-white' : 'text-primary dark:text-foreground',
        )}
      >
        মিস্ত্রী <span className={onDark ? 'text-highlight' : 'text-action'}>২৪/৭</span>
      </span>
    </Link>
  );
}
