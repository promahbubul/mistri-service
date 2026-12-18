'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  adminUpdateCustomerBodySchema,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
  type AdminUpdateCustomerBody,
} from '@/contracts';
import { Pencil, Phone } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { formatDate, formatDateTime } from '@/lib/format';

import { useUpdateCustomer } from '../hooks';

import { CustomerStatus } from './customer-columns';
import { ResetPasswordCard } from './reset-password-card';

/** One customer for the staff: the account, a name edit and the password reset. */
export function CustomerDetail({ customer }: { customer: AdminCustomer }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-start gap-4">
            <Avatar
              src={customer.avatarUrl}
              name={customer.name ?? ''}
              className="size-16 text-xl"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h2 className="text-xl font-bold break-words">{customer.name || 'নাম দেওয়া নেই'}</h2>
              <div className="flex">
                <CustomerStatus customer={customer} />
              </div>
              <a
                href={`tel:${customer.phone}`}
                className="flex w-fit items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
              >
                <Phone className="size-4" aria-hidden />
                {formatPhoneLocal(customer.phone)}
              </a>
            </div>
          </div>
          {editing ? (
            <NameForm customer={customer} onDone={() => setEditing(false)} />
          ) : (
            <Button variant="outline" className="h-10 w-fit" onClick={() => setEditing(true)}>
              <Pencil className="size-4" aria-hidden />
              নাম বদলান
            </Button>
          )}
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow label="বুকিং" value={`${toBanglaDigits(customer.bookingCount)}টি`} />
            <DetailRow label="অর্ডার" value={`${toBanglaDigits(customer.orderCount)}টি`} />
            <DetailRow label="যোগ দিয়েছেন" value={formatDate(customer.createdAt)} />
            <DetailRow
              label="শেষ লগইন"
              value={customer.lastLoginAt ? formatDateTime(customer.lastLoginAt) : 'কখনো না'}
            />
          </dl>
        </CardContent>
      </Card>
      <ResetPasswordCard userId={customer.id} name={customer.name} phone={customer.phone} />
    </div>
  );
}

function NameForm({ customer, onDone }: { customer: AdminCustomer; onDone: () => void }) {
  const update = useUpdateCustomer();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<AdminUpdateCustomerBody>({
    resolver: zodResolver(adminUpdateCustomerBodySchema),
    defaultValues: { name: customer.name ?? '' },
    mode: 'onTouched',
  });
  const error = form.formState.errors.name?.message;

  const submit = form.handleSubmit((body) => {
    setFormError(null);
    update.mutate(
      { id: customer.id, body },
      {
        onSuccess: () => {
          toast.success('নাম বদলানো হয়েছে');
          onDone();
        },
        onError: (problem) => setFormError(applyApiError(problem, ['name'], form.setError)),
      },
    );
  });

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
      <FormField id="customer-name" label="নাম" error={error}>
        <Input
          id="customer-name"
          autoComplete="off"
          className="h-11"
          maxLength={100}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy('customer-name', error)}
          {...form.register('name')}
        />
      </FormField>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-10" onClick={onDone}>
          বাতিল
        </Button>
        <Button type="submit" className="h-10" disabled={update.isPending}>
          {update.isPending ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
        </Button>
      </div>
    </form>
  );
}
