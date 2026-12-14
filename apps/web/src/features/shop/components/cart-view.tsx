'use client';

import { formatTaka } from '@/contracts';
import { ShoppingCart, Trash2 } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';

import { cartTotals, hasUnavailable, isShort, type CartLine } from '../cart';
import { useCart, useCartReady } from '../cart-store';
import { priceText, stockText } from '../format';
import { useCartLines } from '../hooks';

import { ProductImage } from './product-image';
import { QuantityInput } from './quantity-input';

export function EmptyCart() {
  return (
    <EmptyState
      icon={ShoppingCart}
      illustration="orders"
      title="কার্টে কিছু নেই"
      description="শপ থেকে পণ্য বেছে কার্টে রাখুন।"
      action={
        <Button asChild variant="action" className="h-11 px-5">
          <Link href="/shop">শপে যান</Link>
        </Button>
      }
    />
  );
}

export function CartSkeleton() {
  return (
    <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
      <span className="sr-only">কার্ট আনা হচ্ছে…</span>
    </div>
  );
}

/** What is in the cart, with today's prices. Anyone can fill it; ordering needs a login. */
export function CartView() {
  const ready = useCartReady();
  const count = useCart((state) => state.items.length);
  const { lines, error, isRefetching, retry } = useCartLines();

  if (!ready) return <CartSkeleton />;
  if (count === 0) return <EmptyCart />;
  if (error) {
    return (
      <ErrorState message={toApiError(error).message} onRetry={retry} retrying={isRefetching} />
    );
  }
  if (!lines) return <CartSkeleton />;

  const { subtotal } = cartTotals(lines, 'PICKUP', 0);
  const blocked = hasUnavailable(lines);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
      <ul className="flex flex-col gap-3">
        {lines.map((line) => (
          <li key={line.item.productId}>
            <CartRow line={line} />
          </li>
        ))}
      </ul>
      <Card className="lg:sticky lg:top-20">
        <CardContent className="flex flex-col gap-3">
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-semibold">পণ্যের দাম</span>
            <span aria-live="polite" className="text-2xl font-bold">
              {formatTaka(subtotal)}
            </span>
          </p>
          <p className="text-sm text-muted-foreground">
            বাসায় পৌঁছে নিলে ডেলিভারি চার্জ পরের ধাপে যোগ হবে।
          </p>
          {blocked ? (
            <>
              <p role="alert" className="text-sm text-destructive">
                যে পণ্য এখন বিক্রি হচ্ছে না, সেটা বাদ দিলে অর্ডার দিতে পারবেন।
              </p>
              <Button disabled variant="action" className="h-11 text-base">
                অর্ডার করতে এগোন
              </Button>
            </>
          ) : (
            <Button asChild variant="action" className="h-11 text-base">
              {/* Signed out: proxy.ts sends them to login first, then back here. */}
              <Link href="/checkout">অর্ডার করতে এগোন</Link>
            </Button>
          )}
          <Button asChild variant="link" className="h-11">
            <Link href="/shop">আরও পণ্য দেখুন</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function CartRow({ line }: { line: CartLine }) {
  const { item, product } = line;
  const setQuantity = useCart((state) => state.setQuantity);
  const remove = useCart((state) => state.remove);
  return (
    <Card>
      <CardContent className="flex gap-3">
        <ProductImage
          src={product?.images[0]?.url}
          alt=""
          className="size-20 shrink-0 rounded-lg border"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {product ? (
                <Link
                  href={`/shop/${product.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {product.nameBn}
                </Link>
              ) : (
                <span className="font-medium">{item.nameBn}</span>
              )}
              <p className="text-sm text-muted-foreground">
                {product ? priceText(product) : 'এখন আর বিক্রি হচ্ছে না'}
              </p>
            </div>
            <Button
              variant="ghost"
              className="size-11 text-destructive"
              aria-label={`${item.nameBn} বাদ দিন`}
              onClick={() => remove(item.productId)}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
          {product ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <QuantityInput
                value={item.quantity}
                onChange={(quantity) => setQuantity(item.productId, quantity)}
                label={`${item.nameBn}, পরিমাণ`}
              />
              <span className="font-semibold">{formatTaka(product.price * item.quantity)}</span>
            </div>
          ) : null}
          {product && isShort(line) ? (
            <p className="text-sm text-destructive">
              {stockText(product)}। পরিমাণ না কমালে অর্ডার নিশ্চিত নাও হতে পারে।
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
