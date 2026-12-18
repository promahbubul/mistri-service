'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  adminCreateCustomerBodySchema,
  formatPhoneLocal,
  type AdminCreateCustomerBody,
  type AdminCreateCustomerResponse,
} from '@/contracts';
import { Copy, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';

import { useCreateCustomer } from '../hooks';

type CreateForm = z.input<typeof adminCreateCustomerBodySchema>;
const EMPTY: CreateForm = { name: '', phone: '' };

/**
 * "নতুন গ্রাহক": an admin opens an account for someone on the phone or at the office, as many
 * as needed, with no OTP. The temporary password lives only in this window.
 */
export function CreateCustomerButton() {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<AdminCreateCustomerResponse | null>(null);
  const close = (next: boolean) => {
    setOpen(next);
    if (!next) setCreated(null);
  };
  return (
    <>
      <Button className="h-11 w-full px-4 sm:w-fit" onClick={() => setOpen(true)}>
        <UserPlus aria-hidden />
        নতুন গ্রাহক
      </Button>
      <FormDialog
        open={open}
        onOpenChange={close}
        title="নতুন গ্রাহকের অ্যাকাউন্ট"
        description="OTP লাগবে না। প্রথম লগইনে গ্রাহককে নতুন পাসওয়ার্ড বানাতে হবে।"
      >
        {created ? (
          <Created
            created={created}
            onDone={() => close(false)}
            onAnother={() => setCreated(null)}
          />
        ) : (
          <CreateForm onCreated={setCreated} />
        )}
      </FormDialog>
    </>
  );
}

function CreateForm({ onCreated }: { onCreated: (created: AdminCreateCustomerResponse) => void }) {
  const create = useCreateCustomer();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CreateForm, unknown, AdminCreateCustomerBody>({
    resolver: zodResolver(adminCreateCustomerBodySchema),
    defaultValues: EMPTY,
  });
  const { errors } = form.formState;
  const submit = form.handleSubmit((body) => {
    setFormError(null);
    create.mutate(body, {
      onSuccess: onCreated,
      onError: (problem) => setFormError(applyApiError(problem, ['name', 'phone'], form.setError)),
    });
  });
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <FormField id="new-customer-name" label="নাম" error={errors.name?.message}>
        <Input
          id="new-customer-name"
          autoComplete="off"
          className="h-11"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={describedBy('new-customer-name', errors.name?.message)}
          {...form.register('name')}
        />
      </FormField>
      <FormField id="new-customer-phone" label="মোবাইল নম্বর" error={errors.phone?.message}>
        <Input
          id="new-customer-phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="01XXXXXXXXX"
          className="h-11"
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={describedBy('new-customer-phone', errors.phone?.message)}
          {...form.register('phone')}
        />
      </FormField>
      <FormError message={formError} />
      <Button type="submit" size="lg" className="h-11" disabled={create.isPending}>
        {create.isPending ? 'খোলা হচ্ছে…' : 'অ্যাকাউন্ট খুলুন'}
      </Button>
    </form>
  );
}

function Created({
  created,
  onDone,
  onAnother,
}: {
  created: AdminCreateCustomerResponse;
  onDone: () => void;
  onAnother: () => void;
}) {
  const { customer, temporaryPassword } = created;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <strong>{customer.name ?? 'গ্রাহক'}</strong> ({formatPhoneLocal(customer.phone)})-এর অ্যাকাউন্ট
        খোলা হয়েছে।
      </p>
      <div role="status" className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">অস্থায়ী পাসওয়ার্ড</p>
        <p className="rounded-lg bg-primary/10 p-3 font-mono text-2xl font-semibold tracking-wider break-all select-all">
          {temporaryPassword}
        </p>
      </div>
      <p className="text-sm">
        এটা <strong>একবারই দেখা যাবে</strong>। গ্রাহককে বলে দিন; প্রথম লগইনে নতুন পাসওয়ার্ড বানাতে হবে।
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="h-11 px-4"
          onClick={() =>
            void navigator.clipboard
              .writeText(temporaryPassword)
              .then(() => toast.success('পাসওয়ার্ড কপি হয়েছে'))
              .catch(() => toast.error('কপি করা যায়নি, দেখে লিখে নিন'))
          }
        >
          <Copy aria-hidden />
          কপি করুন
        </Button>
        <Button variant="outline" className="h-11 px-4" onClick={onAnother}>
          আরেকজন
        </Button>
        <Button className="h-11 px-5" onClick={onDone}>
          হয়ে গেছে
        </Button>
      </div>
    </div>
  );
}
