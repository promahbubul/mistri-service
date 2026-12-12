'use client';

import { PRODUCT_UNIT_LABELS, toBanglaDigits, type AdminProduct } from '@mistri/shared';
import { PackageSearch, Pencil, Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Chip } from '@/features/bookings/components/chip';
import { ProductImage } from '@/features/shop/components/product-image';
import { StockBadge } from '@/features/shop/components/stock-badge';
import { SEARCH_MAX_LENGTH } from '@/features/shop/filters';
import { priceText, stockLevel } from '@/features/shop/format';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import type { AdminProductFilter } from '../api';
import { useAdminProducts, useUpdateProduct } from '../hooks';

import { ProductForm } from './product-form';

const NO_FILTER: AdminProductFilter = {
  q: undefined,
  skill: undefined,
  isActive: undefined,
  inStock: undefined,
};

type Choice<T> = readonly [T | undefined, string];
const ACTIVE_CHOICES: readonly Choice<boolean>[] = [
  [undefined, 'সব'],
  [true, 'চালু'],
  [false, 'বন্ধ'],
];
const STOCK_CHOICES: readonly Choice<boolean>[] = [
  [undefined, 'সব'],
  [true, 'স্টকে আছে'],
  [false, 'স্টক শেষ'],
];

/** The admin's "পণ্য": find, add, change and switch off what the shop sells. */
export function AdminProductsView() {
  const [filter, setFilter] = useState(NO_FILTER);
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState(false);
  const skills = useSkills();
  const list = useAdminProducts(filter);
  const products = list.data?.pages.flatMap((page) => page.data) ?? [];
  const filtered = Object.values(filter).some((value) => value !== undefined);
  const change = (next: Partial<AdminProductFilter>) =>
    setFilter((current) => ({ ...current, ...next }));

  const search = (event: FormEvent) => {
    event.preventDefault();
    change({ q: typed.trim() || undefined });
  };

  return (
    <div className="flex flex-col gap-4">
      {adding ? (
        <Card className="border-primary">
          <CardContent>
            <ProductForm onClose={() => setAdding(false)} />
          </CardContent>
        </Card>
      ) : (
        <Button className="h-11 w-fit px-5" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          নতুন পণ্য
        </Button>
      )}

      <form role="search" className="flex gap-2 sm:max-w-xl" onSubmit={search}>
        <Input
          type="search"
          aria-label="পণ্যের নাম দিয়ে খুঁজুন"
          placeholder="পণ্যের নাম, যেমন তার"
          className="h-11 flex-1"
          maxLength={SEARCH_MAX_LENGTH}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            if (event.target.value === '') change({ q: undefined });
          }}
        />
        <Button type="submit" size="lg" className="h-11 px-4">
          <Search aria-hidden />
          খুঁজুন
        </Button>
      </form>
      <div className="flex flex-col gap-2">
        <Choices
          label="শপে"
          choices={ACTIVE_CHOICES}
          value={filter.isActive}
          onChange={(isActive) => change({ isActive })}
        />
        <Choices
          label="স্টক"
          choices={STOCK_CHOICES}
          value={filter.inStock}
          onChange={(inStock) => change({ inStock })}
        />
        {skills.data ? (
          <Choices
            label="বিভাগ"
            choices={[
              [undefined, 'সব'],
              ...skills.data.map((skill): Choice<number> => [skill.id, skill.nameBn]),
            ]}
            value={filter.skill}
            onChange={(skill) => change({ skill })}
          />
        ) : null}
      </div>

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">পণ্যের তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && products.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={filtered ? 'এমন কোনো পণ্য নেই' : 'শপে এখনো কোনো পণ্য নেই'}
          description={
            filtered ? 'নামের বানান দেখুন, কিংবা ফিল্টার মুছে খুঁজুন।' : '"নতুন পণ্য" চেপে প্রথমটা যোগ করুন।'
          }
          action={
            filtered ? (
              <Button
                variant="outline"
                className="h-11 px-5"
                onClick={() => {
                  setTyped('');
                  setFilter(NO_FILTER);
                }}
              >
                ফিল্টার মুছুন
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="grid items-start gap-3 xl:grid-cols-2">
            {products.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </ul>
          {list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : list.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 self-center px-6"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও দেখুন'}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

function Choices<T extends boolean | number>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly Choice<T>[];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span aria-hidden className="w-12 text-sm text-muted-foreground">
        {label}
      </span>
      {choices.map(([choice, text]) => (
        <Chip key={String(choice)} selected={value === choice} onClick={() => onChange(choice)}>
          {text}
        </Chip>
      ))}
    </div>
  );
}

/** One product. The form opens in its place, so the admin does not lose their spot in the list. */
function ProductRow({ product }: { product: AdminProduct }) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateProduct();

  if (editing) {
    return (
      <li className="rounded-xl border border-primary bg-card p-4 xl:col-span-2">
        <ProductForm product={product} onClose={() => setEditing(false)} />
      </li>
    );
  }

  const isActive =
    (update.isPending ? update.variables.body.isActive : undefined) ?? product.isActive;
  const toggle = (next: boolean) =>
    update.mutate(
      { id: product.id, body: { isActive: next } },
      { onError: (error) => toast.error(toApiError(error).message) },
    );

  return (
    <li className="flex gap-3 rounded-xl border bg-card p-4">
      <ProductImage
        src={product.images[0]?.url}
        alt=""
        className={cn('size-20 shrink-0 rounded-lg', !isActive && 'opacity-50')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-semibold break-words">{product.nameBn}</h2>
        <p className="font-medium text-primary">{priceText(product)}</p>
        <p className="text-sm text-muted-foreground">
          {product.skills.map((skill) => skill.nameBn).join(', ')}
        </p>
        <div>
          {stockLevel(product.stock) === 'IN' ? (
            <Badge variant="secondary">
              স্টক {toBanglaDigits(product.stock)} {PRODUCT_UNIT_LABELS[product.unit]}
            </Badge>
          ) : (
            <StockBadge product={product} />
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <Switch
              checked={isActive}
              disabled={update.isPending}
              aria-label={`${product.nameBn} শপে চালু`}
              onCheckedChange={toggle}
            />
            {isActive ? 'চালু' : 'বন্ধ'}
          </label>
          <Button
            variant="outline"
            className="h-11 px-4"
            aria-label={`${product.nameBn} বদলান`}
            disabled={update.isPending}
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden />
            বদলান
          </Button>
        </div>
      </div>
    </li>
  );
}
