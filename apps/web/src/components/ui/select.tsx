import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** The browser's own select, styled like the inputs: right for short lists of fixed choices. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-11 w-full min-w-0 cursor-pointer rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
      {...props}
    />
  );
}
