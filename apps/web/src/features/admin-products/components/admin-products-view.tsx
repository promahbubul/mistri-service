'use client';

import type { AdminProduct } from '@/contracts';
import { PackageSearch, Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Choices, type Choice } from '@/features/bookings/components/choices';
import { ProductImage } from '@/features/shop/components/product-image';
import { SEARCH_MAX_LENGTH } from '@/features/shop/filters';
import { priceText } from '@/features/shop/format';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import type { AdminProductFilter } from '../api';
import { useAdminProducts } from '../hooks';

import { ProductActiveSwitch, ProductEditButton } from './product-cells';
import { ProductStock, productColumns } from './product-columns';
import { ProductForm } from './product-form';

const NO_FILTER: AdminProductFilter = {
  q: undefined,
  skill: undefined,
  isActive: undefined,
  inStock: undefined,
};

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
      <Button className="h-11 w-fit px-5" onClick={() => setAdding(true)}>
        <Plus aria-hidden />
        নতুন পণ্য
      </Button>
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        side="right"
        title="নতুন পণ্য"
        description="নাম, দাম, স্টক আর ছবি দিন। চালু রাখলে সাথে সাথে শপে দেখা যাবে।"
      >
        <ProductForm onClose={() => setAdding(false)} />
      </FormDialog>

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
        <DataTableSkeleton />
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
          <DataTable
            label="পণ্য"
            columns={productColumns}
            data={products}
            getRowId={(product) => String(product.id)}
            renderCard={(product) => <ProductRow product={product} />}
          />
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

/** One product as a card, for phones. */
function ProductRow({ product }: { product: AdminProduct }) {
  return (
    <article className="flex gap-3 rounded-xl border bg-card p-4">
      <ProductImage
        src={product.images[0]?.url}
        alt=""
        className={cn('size-20 shrink-0 rounded-lg', !product.isActive && 'opacity-50')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-semibold break-words">{product.nameBn}</h2>
        <p className="font-medium text-primary">{priceText(product)}</p>
        <p className="text-sm text-muted-foreground">
          {product.skills.map((skill) => skill.nameBn).join(', ')}
        </p>
        <div>
          <ProductStock product={product} />
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <ProductActiveSwitch product={product} />
          <ProductEditButton product={product} />
        </div>
      </div>
    </article>
  );
}
