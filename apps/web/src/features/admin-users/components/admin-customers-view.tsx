'use client';

import { formatPhoneLocal, toBanglaDigits, type AdminCustomer } from '@/contracts';
import { UserSearch } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Avatar } from '@/components/ui/avatar';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { searchText } from '@/features/admin-workers/actions';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { formatDate } from '@/lib/format';

import { useAdminCustomers } from '../hooks';

import { CreateCustomerButton } from './create-customer';
import { CustomerStatus, DetailButton, customerColumns } from './customer-columns';
import { CustomerDetail } from './customer-detail';

/** The admin's "গ্রাহক": every customer account, searchable, with a password reset. */
export function AdminCustomersView() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminCustomers(q, pageSize);
  const pager = usePager(list, [q, pageSize]);
  const customers = pager.rows;
  // The newest copy of the open customer, so an edit shows at once.
  const selected = customers.find((customer) => customer.id === selectedId) ?? null;
  const open = (customer: AdminCustomer) => setSelectedId(customer.id);
  const columns = useMemo(() => customerColumns(open), []);

  const search = setQ;
  const clear = () => {
    setTyped('');
    setQ(undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <CreateCustomerButton />
      <FilterBar onClear={q ? clear : undefined}>
        <SearchBox
          label="নাম বা ফোন দিয়ে খুঁজুন"
          placeholder="নাম বা ফোন নম্বর"
          maxLength={100}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={search}
        />
      </FilterBar>

      <Dialog open={selected !== null} onOpenChange={(next) => !next && setSelectedId(null)}>
        <DialogContent side="right" className="sm:max-w-2xl" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>গ্রাহকের বিস্তারিত</DialogTitle>
          </DialogHeader>
          <DialogBody className="bg-background">
            {selected ? <CustomerDetail key={selected.id} customer={selected} /> : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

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
              <CustomerCard customer={customer} onOpen={() => open(customer)} />
            )}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One customer as a card, for phones. */
function CustomerCard({ customer, onOpen }: { customer: AdminCustomer; onOpen: () => void }) {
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
      <DetailButton onClick={onOpen} />
    </article>
  );
}
