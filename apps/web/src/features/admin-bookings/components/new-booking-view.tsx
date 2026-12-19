'use client';

import { formatPhoneLocal } from '@/contracts';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { SearchBox } from '@/components/form/search-box';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAdminCustomer, useAdminCustomers } from '@/features/admin-users/hooks';
import { searchText } from '@/features/admin-workers/actions';
import { toApiError } from '@/lib/api-error';

import { NewBookingForm } from './booking-draft-form';

/** /admin/bookings/new?customer=<id>: a booking taken by phone; without a customer, pick one. */
export function NewBookingView() {
  const router = useRouter();
  const customerId = useSearchParams().get('customer');
  return (
    <div className="flex w-full max-w-4xl flex-col gap-4">
      <Link
        href="/admin/bookings"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব বুকিং
      </Link>
      <h1 className="text-2xl font-bold">নতুন বুকিং</h1>
      {customerId ? (
        <>
          <ChosenCustomer id={customerId} />
          <Card>
            <CardContent>
              <NewBookingForm
                key={customerId}
                customerId={customerId}
                onCancel={() => router.push('/admin/bookings')}
                onCreated={(booking) => {
                  toast.success('বুকিং হয়েছে। এবার মিস্ত্রী দিন।');
                  router.replace(`/admin/bookings/${booking.id}`);
                }}
              />
            </CardContent>
          </Card>
        </>
      ) : (
        <CustomerPicker />
      )}
    </div>
  );
}

function ChosenCustomer({ id }: { id: string }) {
  const { data, error } = useAdminCustomer(id);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p>
        <span className="text-muted-foreground">গ্রাহক: </span>
        {data ? (
          <strong>
            {data.name || 'নাম দেওয়া নেই'} · {formatPhoneLocal(data.phone)}
          </strong>
        ) : error ? (
          <span className="text-destructive">{toApiError(error).message}</span>
        ) : (
          '…'
        )}
      </p>
      <Link
        href="/admin/bookings/new"
        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        অন্য গ্রাহক
      </Link>
    </div>
  );
}

function CustomerPicker() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const list = useAdminCustomers({ q, status: 'ACTIVE' }, 10);
  const customers = list.data?.pages[0]?.data ?? [];
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">কোন গ্রাহকের জন্য?</h2>
        <SearchBox
          label="নাম বা ফোন দিয়ে গ্রাহক খুঁজুন"
          placeholder="গ্রাহকের নাম বা ফোন"
          maxLength={50}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={setQ}
        />
        {list.isPending ? (
          <div aria-busy className="h-40 animate-pulse rounded-lg bg-muted">
            <span className="sr-only">গ্রাহকদের আনা হচ্ছে…</span>
          </div>
        ) : list.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            {toApiError(list.error).message}
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
              আবার চেষ্টা করুন
            </Button>
          </div>
        ) : customers.length === 0 ? (
          <p className="text-muted-foreground">
            এই নামে বা নম্বরে গ্রাহক নেই।{' '}
            <Link
              href="/admin/customers"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              গ্রাহকের পাতা থেকে
            </Link>{' '}
            আগে যোগ করুন।
          </p>
        ) : (
          <ul className="divide-y">
            {customers.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/admin/bookings/new?customer=${customer.id}`}
                  className="flex flex-col rounded-lg py-2.5 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="font-medium break-words">
                    {customer.name || 'নাম দেওয়া নেই'}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {formatPhoneLocal(customer.phone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
