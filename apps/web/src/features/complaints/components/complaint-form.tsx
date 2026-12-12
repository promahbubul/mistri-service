'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { COMPLAINT_DESCRIPTION_MAX_LENGTH } from '@mistri/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useBooking, useRecentBookings } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import {
  bookingOption,
  complaintFormSchema,
  toComplaintBody,
  type ComplaintFormValues,
} from '../complaints';
import { useCreateComplaint } from '../hooks';

/** /complaints/new?booking=<id>: a new key, so a link from another booking starts afresh. */
export function ComplaintFormPage() {
  const booking = useSearchParams().get('booking') ?? '';
  return <ComplaintForm key={booking} bookingId={booking} />;
}

function ComplaintForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const create = useCreateComplaint();
  const [formError, setFormError] = useState<string | null>(null);
  const [alreadyOpen, setAlreadyOpen] = useState(false);
  const form = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintFormSchema),
    defaultValues: { bookingId, description: '' },
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    setAlreadyOpen(false);
    create.mutate(toComplaintBody(values), {
      onSuccess: () => {
        toast.success('অভিযোগ পাঠানো হয়েছে');
        // The page stays alive behind the next one; coming back must find it empty.
        form.reset({ bookingId: '', description: '' });
        router.replace('/complaints');
      },
      onError: (failure) => {
        const error = toApiError(failure);
        const { description } = error.fieldErrors();
        setAlreadyOpen(error.code === 'COMPLAINT_ALREADY_OPEN');
        if (description) form.setError('description', { type: 'server', message: description });
        else setFormError(error.message);
      },
    });
  });

  const error = errors.description?.message;
  const hint = 'কবে, কী হয়েছে আর আপনি কী চান, লিখুন। কারও NID বা পাসওয়ার্ড লিখবেন না।';
  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <BookingField selectedId={bookingId} field={form.register('bookingId')} />
          <FormField id="description" label="কী সমস্যা হয়েছে" error={error} hint={hint}>
            <Textarea
              id="description"
              rows={6}
              maxLength={COMPLAINT_DESCRIPTION_MAX_LENGTH}
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy('description', error, hint)}
              {...form.register('description')}
            />
          </FormField>
          <FormError message={formError} />
          {alreadyOpen ? (
            <p>
              নতুন করে লেখার দরকার নেই, অ্যাডমিন আগেরটা দেখছেন।{' '}
              <Link href="/complaints" className="font-medium text-primary underline">
                আগের অভিযোগ দেখুন
              </Link>
            </p>
          ) : null}
          <Button
            type="submit"
            variant="action"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={create.isPending}
          >
            {create.isPending ? 'পাঠানো হচ্ছে…' : 'অভিযোগ পাঠান'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Which booking it is about. Without the list a general complaint can still be sent. */
function BookingField({ selectedId, field }: { selectedId: string; field: UseFormRegisterReturn }) {
  const recent = useRecentBookings();
  if (recent.isPending) {
    return (
      <div aria-busy className="h-18 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">আপনার বুকিং আনা হচ্ছে…</span>
      </div>
    );
  }
  // 403: a worker who is not approved yet has no bookings.
  if (recent.isError && toApiError(recent.error).status === 403) return null;
  const bookings = recent.data ?? [];
  const older = selectedId !== '' && !bookings.some((booking) => booking.id === selectedId);
  const hint = recent.isError ? 'আপনার বুকিংয়ের তালিকা আনা যায়নি।' : undefined;
  return (
    <FormField id="bookingId" label="কোন বুকিং নিয়ে" hint={hint}>
      <select
        id="bookingId"
        className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-describedby={describedBy('bookingId', undefined, hint)}
        {...field}
      >
        <option value="">কোনো বুকিং নিয়ে নয়</option>
        {older ? <OlderBooking id={selectedId} /> : null}
        {bookings.map((booking) => (
          <option key={booking.id} value={booking.id}>
            {bookingOption(booking)}
          </option>
        ))}
      </select>
    </FormField>
  );
}

/** The booking the link came from, when it is too old for the list. */
function OlderBooking({ id }: { id: string }) {
  const booking = useBooking(id);
  return (
    <option value={id}>{booking.data ? bookingOption(booking.data) : 'যে বুকিং থেকে এলেন'}</option>
  );
}
