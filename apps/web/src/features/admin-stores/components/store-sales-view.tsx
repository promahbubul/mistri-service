'use client';

import {
  formatTaka,
  toBanglaDigits,
  type ProductSalesRow,
  type StoreSalesQuery,
  type StoreSalesRow,
} from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import {
  Banknote,
  ChartNoAxesCombined,
  Download,
  HandCoins,
  PackageCheck,
  ReceiptText,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { StatTile } from '@/components/layout/stat-tile';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Select } from '@/components/ui/select';
import { useDownloadReport } from '@/features/admin-reports/hooks';
import {
  checkRange,
  periodRange,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  type DateRange,
} from '@/features/admin-reports/ranges';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { useStores, useStoreSales } from '../hooks';

import { StoreName } from './store-parts';

const taka = (poisha: number) => formatTaka(poisha);

/** Profit in red when it is a loss. */
function Profit({ value }: { value: number }) {
  return (
    <span className={cn('font-medium whitespace-nowrap', value < 0 && 'text-destructive')}>
      {taka(value)}
    </span>
  );
}

/** "৩টি" and, when some had no cost price, how many of them. */
function Sold({ row }: { row: Pick<StoreSalesRow, 'quantity' | 'unpricedQuantity'> }) {
  return (
    <span className="flex flex-col items-end">
      <span>{toBanglaDigits(row.quantity)}</span>
      {row.unpricedQuantity > 0 ? (
        <span className="text-xs text-action">
          কেনা দাম নেই {toBanglaDigits(row.unpricedQuantity)}
        </span>
      ) : null}
    </span>
  );
}

const money = (header: string) => ({
  header,
  meta: { align: 'end' as const },
  cell: ({ getValue }: { getValue: () => number }) => (
    <span className="whitespace-nowrap">{taka(getValue())}</span>
  ),
});

const storeColumn = createColumnHelper<StoreSalesRow>();
const storeSalesColumns = [
  storeColumn.accessor((row) => row.store.nameBn, {
    id: 'store',
    header: 'দোকান',
    cell: ({ row }) => <StoreName store={row.original.store} />,
  }),
  storeColumn.accessor('quantity', {
    header: 'বিক্রি (সংখ্যা)',
    meta: { align: 'end' },
    cell: ({ row }) => <Sold row={row.original} />,
  }),
  storeColumn.accessor('revenue', money('বিক্রির টাকা')),
  storeColumn.accessor('cost', money('কেনা দাম')),
  storeColumn.accessor('profit', {
    header: 'লাভ',
    meta: { align: 'end' },
    cell: ({ getValue }) => <Profit value={getValue()} />,
  }),
  storeColumn.accessor('payable', {
    header: 'দোকানের পাওনা',
    meta: { align: 'end' },
    cell: ({ row }) =>
      row.original.store.isOwn ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="font-semibold whitespace-nowrap">{taka(row.original.payable)}</span>
      ),
  }),
];

const productColumn = createColumnHelper<ProductSalesRow>();
const productSalesColumns = [
  productColumn.accessor('nameBn', {
    header: 'পণ্য',
    cell: ({ getValue }) => <span className="font-medium">{getValue()}</span>,
  }),
  productColumn.accessor((row) => row.store.nameBn, {
    id: 'store',
    header: 'দোকান',
    meta: { wide: true },
    cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span>,
  }),
  productColumn.accessor('quantity', {
    header: 'বিক্রি (সংখ্যা)',
    meta: { align: 'end' },
    cell: ({ row }) => <Sold row={row.original} />,
  }),
  productColumn.accessor('revenue', money('বিক্রির টাকা')),
  productColumn.accessor('cost', money('কেনা দাম')),
  productColumn.accessor('profit', {
    header: 'লাভ',
    meta: { align: 'end' },
    cell: ({ getValue }) => <Profit value={getValue()} />,
  }),
];

/** Label and value pairs for the phone cards. */
function Figures({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StoreSalesCard({ row }: { row: StoreSalesRow }) {
  return (
    <article className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-soft">
      <h3>
        <StoreName store={row.store} />
      </h3>
      <Figures
        items={[
          ['বিক্রি (সংখ্যা)', <Sold key="q" row={row} />],
          ['বিক্রির টাকা', taka(row.revenue)],
          ['কেনা দাম', taka(row.cost)],
          ['লাভ', <Profit key="p" value={row.profit} />],
          ...(row.store.isOwn
            ? []
            : [
                ['দোকানের পাওনা', <strong key="d">{taka(row.payable)}</strong>] as [
                  string,
                  ReactNode,
                ],
              ]),
        ]}
      />
    </article>
  );
}

function ProductSalesCard({ row }: { row: ProductSalesRow }) {
  return (
    <article className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-soft">
      <h3 className="font-semibold break-words">{row.nameBn}</h3>
      <p className="text-sm text-muted-foreground">{row.store.nameBn}</p>
      <Figures
        items={[
          ['বিক্রি (সংখ্যা)', <Sold key="q" row={row} />],
          ['বিক্রির টাকা', taka(row.revenue)],
          ['কেনা দাম', taka(row.cost)],
          ['লাভ', <Profit key="p" value={row.profit} />],
        ]}
      />
    </article>
  );
}

/**
 * The admin's "বিক্রি ও লাভ": for delivered orders in the chosen days, what each store and product
 * sold, the cost, the profit and what we owe each other shop. The delivery fee is not counted.
 */
export function StoreSalesView() {
  const prefix = useId();
  const [now] = useState(() => new Date());
  const [range, setRange] = useState<DateRange>(() => periodRange('THIS_MONTH', now));
  const [storeId, setStoreId] = useState<number | undefined>(undefined);
  const stores = useStores();
  const { query: checked, errors } = checkRange(range);
  // The query key is compared by value, so a new object each render is fine.
  const query: StoreSalesQuery | undefined = checked && {
    from: checked.from,
    to: checked.to,
    ...(storeId !== undefined && { storeId }),
  };
  const sales = useStoreSales(query);
  const download = useDownloadReport();

  const dateField = (name: keyof DateRange, label: string) => {
    const id = `${prefix}-${name}`;
    return (
      <FormField id={id} label={label} error={errors[name]}>
        <DatePicker
          id={id}
          clearable={false}
          aria-invalid={Boolean(errors[name])}
          aria-describedby={describedBy(id, errors[name])}
          value={range[name]}
          onChange={(next) => setRange({ ...range, [name]: next })}
        />
      </FormField>
    );
  };
  const storeFieldId = `${prefix}-store`;
  const data = sales.data;
  const totals = data?.totals;

  return (
    <div className="flex w-full flex-col gap-6">
      <section aria-label="সময় আর দোকান" className="flex flex-col gap-3">
        <div role="group" aria-label="সময়" className="flex flex-wrap gap-2">
          {REPORT_PERIODS.map((period) => {
            const dates = periodRange(period, now);
            return (
              <Chip
                key={period}
                selected={range.from === dates.from && range.to === dates.to}
                onClick={() => setRange(dates)}
              >
                {REPORT_PERIOD_LABELS[period]}
              </Chip>
            );
          })}
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-3">
          {dateField('from', 'শুরুর তারিখ')}
          {dateField('to', 'শেষের তারিখ')}
          <FormField id={storeFieldId} label="দোকান">
            <Select
              id={storeFieldId}
              value={storeId ?? ''}
              onChange={(event) =>
                setStoreId(event.target.value ? Number(event.target.value) : undefined)
              }
            >
              <option value="">সব দোকান</option>
              {(stores.data ?? []).map((store) => (
                <option key={store.id} value={store.id}>
                  {store.nameBn}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      </section>

      {!query ? null : sales.isPending ? (
        <DataTableSkeleton />
      ) : sales.isError || !data || !totals ? (
        <ErrorState
          message={toApiError(sales.error).message}
          onRetry={() => void sales.refetch()}
          retrying={sales.isRefetching}
        />
      ) : totals.quantity === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="এই সময়ে কিছু বিক্রি হয়নি"
          description="শুধু ডেলিভারি হওয়া অর্ডার গোনা হয়। অন্য তারিখ বা দোকান বেছে দেখুন।"
        />
      ) : (
        <div
          className={cn('flex flex-col gap-6', sales.isPlaceholderData && 'opacity-60')}
          aria-busy={sales.isPlaceholderData}
        >
          <section aria-label="মোট হিসাব" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="বিক্রির টাকা" value={taka(totals.revenue)} icon={ReceiptText} />
            <StatTile label="কেনা দাম" value={taka(totals.cost)} icon={Banknote} />
            <StatTile
              label="লাভ"
              value={taka(totals.profit)}
              icon={ChartNoAxesCombined}
              tone={totals.profit < 0 ? 'danger' : 'default'}
            />
            <StatTile
              label="অন্য দোকানের পাওনা"
              value={taka(totals.payable)}
              icon={HandCoins}
              tone={totals.payable > 0 ? 'waiting' : 'default'}
            />
          </section>
          <p className="text-sm text-muted-foreground">
            মোট {toBanglaDigits(totals.quantity)}টি পণ্য বিক্রি হয়েছে। ডেলিভারি চার্জ এই হিসাবে নেই।
            {totals.unpricedQuantity > 0
              ? ` ${toBanglaDigits(totals.unpricedQuantity)}টির কেনা দাম দেওয়া নেই, তাই সেগুলো কেনা দাম, লাভ আর পাওনায় ধরা হয়নি।`
              : ''}
          </p>

          <section aria-labelledby={`${prefix}-stores`} className="flex flex-col gap-3">
            <h2 id={`${prefix}-stores`} className="text-lg font-semibold">
              দোকান অনুযায়ী
            </h2>
            <DataTable
              label="দোকান অনুযায়ী বিক্রি"
              columns={storeSalesColumns}
              data={data.stores}
              getRowId={(row) => String(row.store.id)}
              renderCard={(row) => <StoreSalesCard row={row} />}
            />
          </section>

          <section aria-labelledby={`${prefix}-products`} className="flex flex-col gap-3">
            <h2 id={`${prefix}-products`} className="text-lg font-semibold">
              পণ্য অনুযায়ী
            </h2>
            <DataTable
              label="পণ্য অনুযায়ী বিক্রি"
              columns={productSalesColumns}
              data={data.products}
              getRowId={(row) => `${row.productId}:${row.store.id}`}
              renderCard={(row) => <ProductSalesCard row={row} />}
            />
          </section>
        </div>
      )}

      {query ? (
        <section className="flex flex-col gap-2">
          <FormError message={download.isError ? toApiError(download.error).message : null} />
          <Button
            variant="outline"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={download.isPending}
            onClick={() =>
              download.mutate(
                {
                  type: 'store-sales',
                  query: { from: query.from, to: query.to, format: 'xlsx' },
                },
                { onSuccess: () => toast.success('বিক্রি ও লাভের রিপোর্ট নামানো হয়েছে') },
              )
            }
          >
            <Download aria-hidden />
            {download.isPending ? 'তৈরি হচ্ছে…' : 'সব দোকানের পণ্যের হিসাব Excel-এ নামান'}
          </Button>
        </section>
      ) : null}
    </div>
  );
}
