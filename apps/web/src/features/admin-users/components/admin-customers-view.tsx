'use client';

import {
  USER_STATUS_LABELS,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
} from '@/contracts';
import { KeyRound, Search, UserSearch, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchText } from '@/features/admin-workers/actions';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useAdminCustomers } from '../hooks';

import { ResetPasswordCard } from './reset-password-card';

/** The admin's "গ্রাহক": every customer account, searchable, with a password reset. */
export function AdminCustomersView() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const list = useAdminCustomers(q);
  const customers = list.data?.pages.flatMap((page) => page.data) ?? [];

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQ(searchText(typed));
  };
  const clear = () => {
    setTyped('');
    setQ(undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <form role="search" className="flex gap-2 sm:max-w-xl" onSubmit={search}>
        <Input
          type="search"
          aria-label="নাম বা ফোন দিয়ে খুঁজুন"
          placeholder="নাম বা ফোন নম্বর"
          className="h-11 flex-1"
          maxLength={100}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            if (event.target.value === '') setQ(undefined);
          }}
        />
        <Button type="submit" size="lg" className="h-11 px-4">
          <Search aria-hidden />
          খুঁজুন
        </Button>
      </form>
      {q ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p className="break-all">&quot;{q}&quot; দিয়ে খোঁজা হচ্ছে</p>
          <Button variant="outline" onClick={clear}>
            <X aria-hidden />
            খোঁজা মুছুন
          </Button>
        </div>
      ) : null}

      {selected ? (
        <div className="flex flex-col gap-2">
          <ResetPasswordCard
            key={selected.id}
            userId={selected.id}
            name={selected.name}
            phone={selected.phone}
          />
          <Button variant="ghost" className="self-start" onClick={() => setSelected(null)}>
            <X aria-hidden />
            বন্ধ করুন
          </Button>
        </div>
      ) : null}

      {list.isPending ? (
        <div aria-busy className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-md bg-muted" />
          ))}
          <span className="sr-only">গ্রাহকদের তালিকা আনা হচ্ছে…</span>
        </div>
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
          {/* `relative` keeps the sr-only header inside the scroll box, or the whole page scrolls. */}
          <div className="relative overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">গ্রাহকদের তালিকা</caption>
              <thead>
                <tr className="border-b bg-muted/50 text-left text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    গ্রাহক
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    বুকিং
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    অর্ডার
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    যোগ দিয়েছেন
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    শেষ লগইন
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    অবস্থা
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">কাজ</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {customers.map((customer) => (
                  <CustomerRow
                    key={customer.id}
                    customer={customer}
                    selected={selected?.id === customer.id}
                    onReset={() => setSelected(customer)}
                  />
                ))}
              </tbody>
            </table>
          </div>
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

function CustomerRow({
  customer,
  selected,
  onReset,
}: {
  customer: AdminCustomer;
  selected: boolean;
  onReset: () => void;
}) {
  const active = customer.status === 'ACTIVE';
  return (
    <tr className={cn(selected && 'bg-secondary/40')}>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar src={customer.avatarUrl} name={customer.name ?? ''} className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-medium">{customer.name || 'নাম দেওয়া নেই'}</p>
            <p className="text-muted-foreground">{formatPhoneLocal(customer.phone)}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{toBanglaDigits(customer.bookingCount)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{toBanglaDigits(customer.orderCount)}</td>
      <td className="px-4 py-3 whitespace-nowrap">{formatDate(customer.createdAt)}</td>
      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
        {customer.lastLoginAt ? formatDate(customer.lastLoginAt) : 'কখনো না'}
      </td>
      <td className="px-4 py-3">
        <span
          className={cn(
            'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
            active ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive',
          )}
        >
          {USER_STATUS_LABELS[customer.status]}
        </span>
      </td>
      <td className="px-4 py-3 text-right">
        <Button variant="outline" className="h-9 px-3" onClick={onReset}>
          <KeyRound aria-hidden />
          পাসওয়ার্ড রিসেট
        </Button>
      </td>
    </tr>
  );
}
