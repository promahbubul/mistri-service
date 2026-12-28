'use client';

import type { AdminProduct } from '@/contracts';
import { PackageSearch, Plus } from 'lucide-react';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, FilterSelect } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { ProductImage } from '@/features/shop/components/product-image';
import { SEARCH_MAX_LENGTH } from '@/features/shop/filters';
import { priceText } from '@/features/shop/format';
import { useStores } from '@/features/admin-stores/hooks';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { cn } from '@/lib/utils';

import type { AdminProductFilter } from '../api';
import { useAdminProducts } from '../hooks';

import { ProductActiveSwitch, ProductButtons } from './product-cells';
import { ProductStock, productColumns } from './product-columns';
import { ProductForm } from './product-form';

const NO_FILTER: AdminProductFilter = {
  q: undefined,
  skill: undefined,
  isActive: undefined,
  inStock: undefined,
  storeId: undefined,
};

const ACTIVE_CHOICES = [
  [true, 'চালু'],
  [false, 'বন্ধ'],
] as const;
const STOCK_CHOICES = [
  [true, 'স্টকে আছে'],
  [false, 'স্টক শেষ'],
] as const;

/** The admin's "পণ্য": find, add, change and switch off what the shop sells. */
export function AdminProductsView() {
  const [filter, setFilter] = useState(NO_FILTER);
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState(false);
  const skills = useSkills();
  const stores = useStores();
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminProducts(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const products = pager.rows;
  const filtered = Object.values(filter).some((value) => value !== undefined);
  const change = (next: Partial<AdminProductFilter>) =>
    setFilter((current) => ({ ...current, ...next }));

  const search = (q: string | undefined) => change({ q });

  return (
    <div className="flex flex-col gap-4">
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        wide
        title="নতুন পণ্য"
        description="নাম, দাম, স্টক আর ছবি দিন। চালু রাখলে সাথে সাথে শপে দেখা যাবে।"
      >
        <ProductForm onClose={() => setAdding(false)} />
      </FormDialog>

      <div className="flex flex-col-reverse gap-2 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          onClear={
            filtered
              ? () => {
                  setTyped('');
                  setFilter(NO_FILTER);
                }
              : undefined
          }
        >
          <SearchBox
            label="পণ্যের নাম দিয়ে খুঁজুন"
            placeholder="পণ্যের নাম, যেমন তার"
            maxLength={SEARCH_MAX_LENGTH}
            value={typed}
            onValueChange={setTyped}
            onSearch={search}
          />
          <FilterSelect
            label="শপে"
            value={filter.isActive}
            options={ACTIVE_CHOICES}
            onChange={(isActive) => change({ isActive })}
          />
          <FilterSelect
            label="স্টক"
            value={filter.inStock}
            options={STOCK_CHOICES}
            onChange={(inStock) => change({ inStock })}
          />
          {skills.data ? (
            <FilterSelect
              label="বিভাগ"
              value={filter.skill}
              options={skills.data.map((skill) => [skill.id, skill.nameBn] as const)}
              onChange={(skill) => change({ skill })}
            />
          ) : null}
          {stores.data ? (
            <FilterSelect
              label="দোকান"
              value={filter.storeId}
              options={stores.data.map((store) => [store.id, store.nameBn] as const)}
              onChange={(storeId) => change({ storeId })}
            />
          ) : null}
        </FilterBar>
        <Button className="h-11 w-fit shrink-0 px-5" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          নতুন পণ্য
        </Button>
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
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One product as a card, for phones. */
function ProductRow({ product }: { product: AdminProduct }) {
  return (
    <article className="flex gap-3 rounded-xl bg-card shadow-soft p-4">
      <ProductImage
        src={product.images[0]?.url}
        alt=""
        className={cn('size-20 shrink-0 rounded-lg', !product.isActive && 'opacity-50')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-semibold break-words">{product.nameBn}</h2>
        <p className="font-medium text-primary">{priceText(product)}</p>
        <p className="text-sm">{product.store.nameBn}</p>
        <p className="text-sm text-muted-foreground">
          {product.skills.map((skill) => skill.nameBn).join(', ')}
        </p>
        <div>
          <ProductStock product={product} />
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <ProductActiveSwitch product={product} />
          <ProductButtons product={product} />
        </div>
      </div>
    </article>
  );
}
