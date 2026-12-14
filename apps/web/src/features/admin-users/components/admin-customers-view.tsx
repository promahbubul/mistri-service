'use client';

import { formatPhoneLocal, toBanglaDigits, type AdminCustomer } from '@/contracts';
import { UserSearch, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { searchText } from '@/features/admin-workers/actions';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';

import { useAdminCustomers } from '../hooks';

import { CustomerStatus, ResetButton, customerColumns } from './customer-columns';
import { ResetPasswordCard } from './reset-password-card';

/** The admin's "গ্রাহক": every customer account, searchable, with a password reset. */
export function AdminCustomersView() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const list = useAdminCustomers(q);
  const customers = list.data?.pages.flatMap((page) => page.data) ?? [];
  const columns = useMemo(() => customerColumns(setSelected), []);

  const search = setQ;
  const clear = () => {
    setTyped('');
    setQ(undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <SearchBox
        label="নাম বা ফোন দিয়ে খুঁজুন"
        placeholder="নাম বা ফোন নম্বর"
        maxLength={100}
        normalize={searchText}
        value={typed}
        onValueChange={setTyped}
        onSearch={search}
      />
      {q ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p className="break-all">&quot;{q}&quot; দিয়ে খোঁজা হচ্ছে</p>
          <Button variant="outline" onClick={clear}>
            <X aria-hidden />
            খোঁজা মুছুন
          </Button>
        </div>
      ) : null}

      <FormDialog
        open={selected !== null}
        onOpenChange={(next) => !next && setSelected(null)}
        title="পাসওয়ার্ড রিসেট"
        description={selected ? (selected.name ?? selected.phone) : undefined}
      >
        {selected ? (
          <ResetPasswordCard
            key={selected.id}
            bare
            userId={selected.id}
            name={selected.name}
            phone={selected.phone}
          />
        ) : null}
      </FormDialog>

      {list.isPending ? (
        <DataTableSkeleton />
      ) : list.isError && customers.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={UserSearch}
          title={q ? 'কাউকে পাওয়া যায়নি' : 'এখনো কোনো গ্রাহক নেই'}
          description={q ? 'বানান বা নম্বর মিলিয়ে দেখুন।' : undefined}
        />
      ) : (
        <>
          <DataTable
            label="গ্রাহক"
            columns={columns}
            data={customers}
            getRowId={(customer) => String(customer.id)}
            renderCard={(customer) => (
              <CustomerCard customer={customer} onReset={() => setSelected(customer)} />
            )}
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

/** One customer as a card, for phones. */
function CustomerCard({ customer, onReset }: { customer: AdminCustomer; onReset: () => void }) {
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <Avatar src={customer.avatarUrl} name={customer.name ?? ''} className="size-11" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold break-words">{customer.name || 'নাম দেওয়া নেই'}</h2>
            <CustomerStatus customer={customer} />
          </div>
          <p className="text-sm text-muted-foreground">{formatPhoneLocal(customer.phone)}</p>
          <p className="text-sm">
            বুকিং {toBanglaDigits(customer.bookingCount)} · অর্ডার{' '}
            {toBanglaDigits(customer.orderCount)}
          </p>
          <p className="text-xs text-muted-foreground">
            যোগ দিয়েছেন {formatDate(customer.createdAt)} · শেষ লগইন{' '}
            {customer.lastLoginAt ? formatDate(customer.lastLoginAt) : 'কখনো না'}
          </p>
        </div>
      </div>
      <ResetButton onClick={onReset} />
    </article>
  );
}
