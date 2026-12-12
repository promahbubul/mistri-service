'use client';

import { ORDER_MAX_LINES, PRODUCT_UNIT_LABELS, toBanglaDigits, type Product } from '@mistri/shared';
import { ShoppingCart } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

import { useCart } from '../cart-store';

import { QuantityInput } from './quantity-input';

export function AddToCart({ product }: { product: Product }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const add = useCart((state) => state.add);
  const inCart = useCart(
    (state) => state.items.find((item) => item.productId === product.id)?.quantity ?? 0,
  );
  const unit = PRODUCT_UNIT_LABELS[product.unit];

  if (product.stock === 0) {
    return (
      <p role="note" className="rounded-lg bg-muted px-3 py-2 text-sm">
        এখন স্টকে নেই। স্টক এলে কিনতে পারবেন।
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <QuantityInput value={quantity} onChange={setQuantity} label={`কত ${unit}`} />
        <span>{unit}</span>
      </div>
      <Button
        variant="action"
        className="h-11 text-base"
        onClick={() => {
          if (!add(product, quantity)) {
            toast.error(`কার্টে সর্বোচ্চ ${toBanglaDigits(ORDER_MAX_LINES)} রকম পণ্য রাখা যায়`);
            return;
          }
          setQuantity(1);
          toast.success('কার্টে রাখা হয়েছে', {
            action: { label: 'কার্ট দেখুন', onClick: () => router.push('/cart') },
          });
        }}
      >
        <ShoppingCart aria-hidden />
        কার্টে রাখুন
      </Button>
      {inCart > 0 ? (
        <p className="text-sm text-muted-foreground">
          কার্টে {toBanglaDigits(inCart)} {unit} আছে।
        </p>
      ) : null}
    </div>
  );
}
