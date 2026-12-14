import Image from 'next/image';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import mark from '../../../public/images/brand/logo-mark.png';
import markWhite from '../../../public/images/brand/logo-mark-white.png';

const SIZES = {
  sm: { mark: 'size-8', name: 'text-lg', place: 'hidden' },
  md: { mark: 'size-9 sm:size-10', name: 'text-xl sm:text-2xl', place: 'text-[0.7rem]' },
  lg: { mark: 'size-12 sm:size-14', name: 'text-2xl sm:text-3xl', place: 'text-xs sm:text-sm' },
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
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            'font-heading font-bold',
            s.name,
            onDark ? 'text-white' : 'text-primary dark:text-foreground',
          )}
        >
          মিস্ত্রী <span className="text-action">২৪/৭</span>
        </span>
        <span
          className={cn(
            'mt-1 font-medium tracking-wide',
            s.place,
            onDark ? 'text-white/75' : 'text-muted-foreground',
          )}
        >
          ফুলবাড়ীয়া
        </span>
      </span>
    </Link>
  );
}
