import { cn } from '@/lib/utils';

/**
 * A person's photo, or the first letter of the name when there is none. Photos are Cloudinary
 * URLs, already sized there, so a plain <img> is fine (no next/image domain config needed).
 */
export function Avatar({
  src,
  name,
  className,
}: {
  src: string | null;
  name: string;
  className?: string;
}) {
  const box = cn('size-14 shrink-0 rounded-xl', className);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- see the comment above
    return <img src={src} alt={`${name}-এর ছবি`} className={cn(box, 'object-cover')} />;
  }
  return (
    <span
      aria-hidden
      className={cn(
        box,
        'flex items-center justify-center bg-primary/10 text-xl font-bold text-primary',
      )}
    >
      {name.trim().charAt(0) || '?'}
    </span>
  );
}
