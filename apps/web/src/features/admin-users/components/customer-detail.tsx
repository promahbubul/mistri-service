'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  adminUpdateCustomerBodySchema,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
  type AdminUpdateCustomerBody,
} from '@/contracts';
import { ArrowLeft, CalendarPlus, Pencil, Phone, UserX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  PersonBookings,
  PersonComplaints,
  PersonOrders,
} from '@/features/admin-people/components/activity';
import { applyApiError } from '@/features/auth/errors';
import { useMe } from '@/features/auth/hooks';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatDateTime } from '@/lib/format';
import type { UploadedPhoto } from '@/lib/upload';

import { useAdminCustomer, useUpdateCustomer } from '../hooks';

import { CustomerStatus } from './customer-columns';
import { ResetPasswordCard } from './reset-password-card';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <CustomerDetail key={id} id={id} />;
}

/** One customer for the staff: the account, what they booked and bought, and the edits. */
function CustomerDetail({ id }: { id: string }) {
  const query = useAdminCustomer(id);
  const customer = query.data;
  return (
    <div className="flex w-full flex-col gap-4">
      <Link
        href="/admin/customers"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব গ্রাহক
      </Link>
      {customer ? (
        <DetailColumns
          main={
            <>
              <Account customer={customer} />
              <PersonBookings title="বুকিং" customerId={customer.id} />
              <PersonOrders buyerId={customer.id} />
              <PersonComplaints userId={customer.id} />
            </>
          }
          side={
            // A deleted account keeps its records only; nothing about it can be changed.
            customer.status === 'DELETED' ? (
              <p className="text-sm text-muted-foreground">
                গ্রাহক নিজে অ্যাকাউন্টটা মুছে ফেলেছেন। শুধু পুরোনো বুকিং আর হিসাব রাখা আছে।
              </p>
            ) : (
              <ResetPasswordCard userId={customer.id} name={customer.name} phone={customer.phone} />
            )
          }
        />
      ) : query.isError ? (
        // A malformed id in the address is a 400 from the api.
        [400, 404].includes(toApiError(query.error).status) ? (
          <EmptyState icon={UserX} title="এই গ্রাহককে পাওয়া যায়নি" />
        ) : (
          <ErrorState
            message={toApiError(query.error).message}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        )
      ) : (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">গ্রাহকের তথ্য আনা হচ্ছে…</span>
        </div>
      )}
    </div>
  );
}

function Account({ customer }: { customer: AdminCustomer }) {
  const [editing, setEditing] = useState(false);
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start gap-4">
          <Avatar
            src={customer.avatarUrl}
            name={customer.name ?? ''}
            className="size-20 text-2xl"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h1 className="text-2xl font-bold break-words">{customer.name || 'নাম দেওয়া নেই'}</h1>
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
          <EditForm customer={customer} onDone={() => setEditing(false)} />
        ) : (
          <>
            <div className={customer.status === 'DELETED' ? 'hidden' : 'flex flex-wrap gap-2'}>
              <Button variant="outline" className="h-11 px-4" onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden />
                তথ্য বদলান
              </Button>
              {customer.status === 'ACTIVE' ? (
                <Button asChild variant="outline" className="h-11 px-4">
                  <Link href={`/admin/bookings/new?customer=${customer.id}`}>
                    <CalendarPlus className="size-4" aria-hidden />
                    তাঁর হয়ে বুক করুন
                  </Link>
                </Button>
              ) : null}
              <BlockButton customer={customer} />
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              <DetailRow label="বুকিং" value={`${toBanglaDigits(customer.bookingCount)}টি`} />
              <DetailRow label="অর্ডার" value={`${toBanglaDigits(customer.orderCount)}টি`} />
              <DetailRow label="যোগ দিয়েছেন" value={formatDate(customer.createdAt)} />
              <DetailRow
                label="শেষ লগইন"
                value={customer.lastLoginAt ? formatDateTime(customer.lastLoginAt) : 'কখনো না'}
              />
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function BlockButton({ customer }: { customer: AdminCustomer }) {
  const [open, setOpen] = useState(false);
  const update = useUpdateCustomer();
  const blocked = customer.status === 'BLOCKED';
  const title = blocked ? 'ব্লক তুলুন' : 'ব্লক করুন';
  const close = () => {
    setOpen(false);
    update.reset();
  };
  return (
    <>
      <Button
        variant={blocked ? 'default' : 'destructive'}
        className="h-11 px-4"
        onClick={() => setOpen(true)}
      >
        {title}
      </Button>
      <FormDialog
        open={open}
        onOpenChange={(next) => !next && close()}
        title={title}
        description={customer.name ?? formatPhoneLocal(customer.phone)}
      >
        <div className="flex flex-col gap-3">
          <p>
            {blocked
              ? 'গ্রাহক আবার লগইন, বুকিং আর অর্ডার করতে পারবেন।'
              : 'গ্রাহক সব জায়গা থেকে লগআউট হয়ে যাবেন, আর লগইন করতে পারবেন না। চলতি বুকিং বা অর্ডার থাকলে আগে ব্যবস্থা নিন। পরে আবার চালু করা যাবে।'}
          </p>
          <FormError message={update.isError ? toApiError(update.error).message : null} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant={blocked ? 'default' : 'destructive'}
              className="h-11 px-5"
              disabled={update.isPending}
              onClick={() =>
                update.mutate(
                  { id: customer.id, body: { status: blocked ? 'ACTIVE' : 'BLOCKED' } },
                  {
                    onSuccess: () => {
                      toast.success(blocked ? 'ব্লক তোলা হয়েছে' : 'গ্রাহক ব্লক হয়েছেন');
                      close();
                    },
                  },
                )
              }
            >
              {update.isPending ? 'হচ্ছে…' : `হ্যাঁ, ${title}`}
            </Button>
            <Button variant="outline" className="h-11 px-5" onClick={close}>
              ফিরে যান
            </Button>
          </div>
        </div>
      </FormDialog>
    </>
  );
}

type EditValues = z.input<typeof adminUpdateCustomerBodySchema>;

/** Name and photo for every staff member; the phone number (the login) only for an ADMIN. */
function EditForm({ customer, onDone }: { customer: AdminCustomer; onDone: () => void }) {
  const isAdmin = useMe().data?.role === 'ADMIN';
  const update = useUpdateCustomer();
  const [photo, setPhoto] = useState<UploadedPhoto | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EditValues, unknown, AdminUpdateCustomerBody>({
    resolver: zodResolver(adminUpdateCustomerBodySchema),
    defaultValues: {
      name: customer.name ?? '',
      phone: isAdmin ? formatPhoneLocal(customer.phone) : undefined,
    },
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(({ name, phone }) => {
    setFormError(null);
    update.mutate(
      {
        id: customer.id,
        body: {
          name,
          phone: phone === customer.phone ? undefined : phone,
          avatarKey: photo?.key,
        },
      },
      {
        onSuccess: () => {
          toast.success('গ্রাহকের তথ্য সংরক্ষণ হয়েছে');
          onDone();
        },
        onError: (problem) =>
          setFormError(applyApiError(problem, ['name', 'phone'], form.setError)),
      },
    );
  });

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <div className="flex flex-col gap-5 sm:flex-row">
        <PhotoField
          label="ছবি"
          purpose="AVATAR"
          shape="square"
          currentUrl={customer.avatarUrl}
          value={photo}
          onChange={setPhoto}
        />
        <div className="grid min-w-0 flex-1 content-start gap-4 sm:grid-cols-2">
          <FormField id="customer-name" label="নাম" error={errors.name?.message}>
            <Input
              id="customer-name"
              autoComplete="off"
              className="h-11"
              maxLength={100}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy('customer-name', errors.name?.message)}
              {...form.register('name')}
            />
          </FormField>
          {isAdmin ? (
            <FormField
              id="customer-phone"
              label="মোবাইল নম্বর"
              hint="বদলালে নতুন নম্বর দিয়ে আবার লগইন করতে হবে"
              error={errors.phone?.message}
            >
              <Input
                id="customer-phone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                className="h-11"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy('customer-phone', errors.phone?.message, 'hint')}
                {...form.register('phone')}
              />
            </FormField>
          ) : null}
        </div>
      </div>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onDone}>
          বাতিল
        </Button>
        <Button type="submit" className="h-11 px-5" disabled={update.isPending}>
          {update.isPending ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
        </Button>
      </div>
    </form>
  );
}
