'use client';

import type { Product } from '@mistri/shared';
import { ArrowLeft, PackageX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Card, CardContent } from '@/components/ui/card';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { toBanglaDigits } from '@/lib/format';
import { cn } from '@/lib/utils';

import { skillHref } from '../filters';
import { priceText } from '../format';
import { useProduct } from '../hooks';

import { AddToCart } from './add-to-cart';
import { CartLink } from './cart-link';
import { ProductImage } from './product-image';
import { StockBadge } from './stock-badge';

/** Public product page. The id comes from the URL in the browser, so the page stays static. */
export function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const product = useProduct(id);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/shop"
          className="flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          সব পণ্য
        </Link>
        <CartLink />
      </div>
      {product.isPending ? (
        <div aria-busy className="h-96 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">লোড হচ্ছে…</span>
        </div>
      ) : product.isError ? (
        <Card>
          {toApiError(product.error).status === 404 ? (
            <EmptyState
              icon={PackageX}
              title="এই পণ্যটি পাওয়া যায়নি"
              description="হয়তো এখন আর বিক্রি হচ্ছে না। শপে অন্য পণ্য দেখুন।"
            />
          ) : (
            <ErrorState
              message={toApiError(product.error).message}
              onRetry={() => void product.refetch()}
              retrying={product.isRefetching}
            />
          )}
        </Card>
      ) : (
        <div className="grid items-start gap-6 sm:grid-cols-2">
          {/* The key starts each product at its first picture. */}
          <Gallery key={product.data.id} product={product.data} />
          <Info product={product.data} />
        </div>
      )}
    </div>
  );
}

function Gallery({ product }: { product: Product }) {
  const [selected, setSelected] = useState(0);
  const image = product.images[selected] ?? product.images[0];
  return (
    <div className="flex flex-col gap-2">
      <ProductImage
        src={image?.url}
        alt={product.nameBn}
        lazy={false}
        className="rounded-xl border"
      />
      {product.images.length > 1 ? (
        <ul className="grid grid-cols-5 gap-2">
          {product.images.map((item, index) => (
            <li key={item.key}>
              <button
                type="button"
                aria-label={`ছবি ${toBanglaDigits(index + 1)}`}
                aria-pressed={item === image}
                onClick={() => setSelected(index)}
                className={cn(
                  'block w-full overflow-hidden rounded-lg border-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  item === image ? 'border-primary' : 'border-border hover:border-primary/50',
                )}
              >
                <ProductImage src={item.url} alt="" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Info({ product }: { product: Product }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">{product.nameBn}</h1>
          <p className="text-2xl font-semibold text-primary">{priceText(product)}</p>
          <StockBadge product={product} />
        </div>
        <AddToCart key={product.id} product={product} />
        {product.description ? (
          <section className="flex flex-col gap-1">
            <h2 className="font-semibold">বিবরণ</h2>
            <p className="leading-relaxed whitespace-pre-line">{product.description}</p>
          </section>
        ) : null}
        {product.skills.length ? (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">যে কাজে লাগে</h2>
            <ul className="flex flex-wrap gap-2">
              {product.skills.map((skill) => (
                <li key={skill.id}>
                  <Link
                    href={skillHref(skill.id)}
                    className="flex min-h-10 items-center gap-1 rounded-full bg-primary/10 px-3 text-sm outline-none hover:bg-primary/20 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <SkillIcon name={skill.icon} className="size-4 text-primary" />
                    {skill.nameBn}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}
