'use client';

import { toBanglaDigits, type Store as StoreRow } from '@/contracts';
import { Plus, Store } from 'lucide-react';
import { useState } from 'react';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { toApiError } from '@/lib/api-error';

import { useStores } from '../hooks';

import {
  StoreActiveSwitch,
  StoreButtons,
  storeColumns,
  StoreContact,
  StoreName,
} from './store-parts';
import { StoreForm } from './store-form';

/** The admin's "দোকান": our own shop and the shops products are bought from. */
export function StoresView() {
  const [adding, setAdding] = useState(false);
  const stores = useStores();

  return (
    <div className="flex flex-col gap-4">
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        title="নতুন দোকান"
        description="যে দোকান থেকে পণ্য এনে বিক্রি করেন। শুধু নাম দিলেই হবে।"
      >
        <StoreForm onClose={() => setAdding(false)} />
      </FormDialog>

      <Button className="h-11 w-fit px-5 sm:self-end" onClick={() => setAdding(true)}>
        <Plus aria-hidden />
        নতুন দোকান
      </Button>

      {stores.isPending ? (
        <DataTableSkeleton />
      ) : stores.isError ? (
        <ErrorState
          message={toApiError(stores.error).message}
          onRetry={() => void stores.refetch()}
          retrying={stores.isRefetching}
        />
      ) : stores.data.length === 0 ? (
        <EmptyState
          icon={Store}
          title="কোনো দোকান নেই"
          description={'"নতুন দোকান" চেপে প্রথমটা যোগ করুন।'}
        />
      ) : (
        <DataTable
          label="দোকান"
          columns={storeColumns}
          data={stores.data}
          getRowId={(store) => String(store.id)}
          renderCard={(store) => <StoreCard store={store} />}
        />
      )}
    </div>
  );
}

/** One store as a card, for phones. */
function StoreCard({ store }: { store: StoreRow }) {
  return (
    <article className="flex flex-col gap-1 rounded-xl bg-card p-4 shadow-soft">
      <h2>
        <StoreName store={store} />
      </h2>
      <p className="text-sm">
        <StoreContact store={store} />
      </p>
      {store.address ? <p className="text-sm text-muted-foreground">{store.address}</p> : null}
      <p className="text-sm">পণ্য {toBanglaDigits(store.productCount)}টি</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <StoreActiveSwitch store={store} />
        <StoreButtons store={store} />
      </div>
    </article>
  );
}
