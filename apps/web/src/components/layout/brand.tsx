import { Wrench } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

/** The app name with its mark, linking home. */
export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn('flex items-center gap-2 font-bold text-primary', className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Wrench className="size-4" aria-hidden />
      </span>
      <span className="text-lg">মিস্ত্রী ২৪/৭</span>
    </Link>
  );
}
