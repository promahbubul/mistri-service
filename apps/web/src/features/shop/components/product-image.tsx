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
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static placeholder */}
        <img src="/images/placeholder/product.webp" alt="" className="size-full object-cover" />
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
