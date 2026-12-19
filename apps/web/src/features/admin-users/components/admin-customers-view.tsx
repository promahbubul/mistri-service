'use client';

import {
  USER_STATUSES,
  USER_STATUS_LABELS,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
  type UserStatus,
} from '@/contracts';
import { UserSearch } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, FilterSelect } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Avatar } from '@/components/ui/avatar';
import { searchText } from '@/features/admin-workers/actions';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { formatDate } from '@/lib/format';

import { useAdminCustomers } from '../hooks';

import { CreateCustomerButton } from './create-customer';
import { CustomerStatus, customerColumns, customerHref } from './customer-columns';

/** The admin's "গ্রাহক": every customer account; a row opens that customer's page. */
export function AdminCustomersView() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [status, setStatus] = useState<UserStatus>();
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminCustomers({ q, status }, pageSize);
  const pager = usePager(list, [q, status, pageSize]);
  const customers = pager.rows;
  const clear = () => {
    setTyped('');
    setQ(undefined);
    setStatus(undefined);
  };
  const filtered = Boolean(q || status);

  return (
    <div className="flex flex-col gap-4">
      <CreateCustomerButton />
      <FilterBar onClear={filtered ? clear : undefined}>
        <SearchBox
          label="নাম বা ফোন দিয়ে খুঁজুন"
          placeholder="নাম বা ফোন নম্বর"
          maxLength={100}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={setQ}
        />
        <FilterSelect
          label="অবস্থা"
          value={status}
          options={USER_STATUSES.map((value) => [value, USER_STATUS_LABELS[value]] as const)}
          onChange={setStatus}
        />
      </FilterBar>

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
          title={filtered ? 'কাউকে পাওয়া যায়নি' : 'এখনো কোনো গ্রাহক নেই'}
          description={filtered ? 'বানান, নম্বর বা ফিল্টার মিলিয়ে দেখুন।' : undefined}
        />
      ) : (
        <>
          <DataTable
            label="গ্রাহক"
            columns={customerColumns}
            data={customers}
            getRowId={(customer) => String(customer.id)}
            rowHref={customerHref}
            renderCard={(customer) => <CustomerCard customer={customer} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One customer as a card, for phones. */
function CustomerCard({ customer }: { customer: AdminCustomer }) {
  return (
    <Link
      href={customerHref(customer)}
      className="flex items-start gap-3 rounded-xl bg-card p-4 shadow-soft transition-shadow outline-none hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Avatar src={customer.avatarUrl} name={customer.name ?? ''} className="size-11" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold break-words">{customer.name || 'নাম দেওয়া নেই'}</h2>
          <CustomerStatus customer={customer} />
        </div>
        <p className="text-sm text-muted-foreground">{formatPhoneLocal(customer.phone)}</p>
        <p className="text-sm">
          বুকিং {toBanglaDigits(customer.bookingCount)} · অর্ডার {toBanglaDigits(customer.orderCount)}
        </p>
        <p className="text-xs text-muted-foreground">
          যোগ দিয়েছেন {formatDate(customer.createdAt)} · শেষ লগইন{' '}
          {customer.lastLoginAt ? formatDate(customer.lastLoginAt) : 'কখনো না'}
        </p>
      </div>
    </Link>
  );
}
