import { Package } from 'lucide-react';

import { cn } from '@/lib/utils';

/** A square product photo, whole and never cropped; a box icon when there is none. */
export function ProductImage({
  src,
  alt,
  className,
  lazy = true,
}: {
  src: string | undefined;
  alt: string;
  className?: string;
  lazy?: boolean;
}) {
  if (!src) {
    return (
      <span
        className={cn('flex aspect-square w-full items-center justify-center bg-muted', className)}
      >
        {/* The light picture glares on a dark page, so dark mode shows an icon instead. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static placeholder */}
        <img
          src="/images/placeholder/product.webp"
          alt=""
          className="size-full object-cover dark:hidden"
        />
        <Package
          className="hidden size-1/2 max-h-10 max-w-10 text-muted-foreground dark:block"
          aria-hidden
        />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary sizes it
    <img
      src={src}
      alt={alt}
      className={cn('aspect-square w-full bg-card object-contain', className)}
      loading={lazy ? 'lazy' : 'eager'}
    />
  );
}
