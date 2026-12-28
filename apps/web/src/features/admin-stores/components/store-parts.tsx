'use client';

import { formatPhoneLocal, toBanglaDigits, type Store } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { DeleteButton } from '@/components/form/delete-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { toApiError } from '@/lib/api-error';

import { useDeleteStore, useUpdateStore } from '../hooks';

import { StoreForm } from './store-form';

export function StoreName({ store }: { store: Pick<Store, 'nameBn' | 'isOwn'> }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2 font-medium">
      {store.nameBn}
      {store.isOwn ? <Badge variant="secondary">নিজের</Badge> : null}
    </span>
  );
}

/** Owner and phone on one line; a dash when neither is known. */
export function StoreContact({ store }: { store: Store }) {
  const parts = [store.ownerName, store.phone && formatPhoneLocal(store.phone)].filter(Boolean);
  return <span className="text-muted-foreground">{parts.length ? parts.join(' · ') : '—'}</span>;
}

/** Opens or closes a store at once. Our own store is always open. */
export function StoreActiveSwitch({ store }: { store: Store }) {
  const update = useUpdateStore();
  if (store.isOwn) return <span className="text-sm text-muted-foreground">সবসময় চালু</span>;
  const isActive =
    (update.isPending ? update.variables.body.isActive : undefined) ?? store.isActive;
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
      <Switch
        checked={isActive}
        disabled={update.isPending}
        aria-label={`${store.nameBn} চালু`}
        onCheckedChange={(next) =>
          update.mutate(
            { id: store.id, body: { isActive: next } },
            { onError: (error) => toast.error(toApiError(error).message) },
          )
        }
      />
      {isActive ? 'চালু' : 'বন্ধ'}
    </label>
  );
}

/** "বদলান" in a window; "মুছুন" only for another shop's store. */
export function StoreButtons({ store }: { store: Store }) {
  const [editing, setEditing] = useState(false);
  const remove = useDeleteStore();
  return (
    <span className="inline-flex items-center gap-1">
      <Button
        variant="outline"
        className="h-10 px-3"
        aria-label={`${store.nameBn} বদলান`}
        onClick={() => setEditing(true)}
      >
        <Pencil aria-hidden />
        বদলান
      </Button>
      {store.isOwn ? null : (
        <DeleteButton
          name={store.nameBn}
          note="দোকানটি একেবারে মুছে যাবে। এর পণ্য বা অর্ডার থাকলে মোছা যায় না, শুধু বন্ধ রাখা যায়।"
          onDelete={() => remove.mutateAsync(store.id)}
        />
      )}
      <FormDialog
        open={editing}
        onOpenChange={setEditing}
        title="দোকান বদলান"
        description={store.nameBn}
      >
        <StoreForm store={store} onClose={() => setEditing(false)} />
      </FormDialog>
    </span>
  );
}

const column = createColumnHelper<Store>();

export const storeColumns = [
  column.accessor('nameBn', {
    header: 'দোকান',
    cell: ({ row }) => <StoreName store={row.original} />,
  }),
  column.accessor((store) => store.ownerName ?? '', {
    id: 'contact',
    header: 'মালিক ও ফোন',
    enableSorting: false,
    cell: ({ row }) => <StoreContact store={row.original} />,
  }),
  column.accessor((store) => store.address ?? '', {
    id: 'address',
    header: 'ঠিকানা',
    enableSorting: false,
    meta: { wide: true },
    cell: ({ getValue }) => <span className="text-muted-foreground">{getValue() || '—'}</span>,
  }),
  column.accessor('productCount', {
    header: 'পণ্য',
    meta: { align: 'end' },
    cell: ({ getValue }) => toBanglaDigits(getValue()),
  }),
  column.accessor('isActive', {
    header: 'অবস্থা',
    cell: ({ row }) => <StoreActiveSwitch store={row.original} />,
  }),
  column.display({
    id: 'edit',
    header: () => <span className="sr-only">বদলান</span>,
    meta: { align: 'end' },
    cell: ({ row }) => <StoreButtons store={row.original} />,
  }),
];
