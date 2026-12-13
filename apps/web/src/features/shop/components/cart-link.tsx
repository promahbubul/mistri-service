'use client';

import { toBanglaDigits } from '@mistri/shared';
import { ShoppingCart } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

import { useCart } from '../cart-store';

/** "কার্ট (৩)": how many different products are in it. */
export function CartLink() {
  const count = useCart((state) => state.items.length);
  return (
    <Button asChild variant="outline" className="h-11 bg-card px-4">
      <Link href="/cart">
        <ShoppingCart aria-hidden />
        কার্ট{count > 0 ? ` (${toBanglaDigits(count)})` : ''}
      </Link>
    </Button>
  );
}
