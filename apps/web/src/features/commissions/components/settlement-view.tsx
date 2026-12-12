'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  MOBILE_WALLET_METHODS,
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_METHODS,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  toBanglaDigits,
  type Commission,
  type CreateSettlementData,
  type PaymentAccounts,
  type Settlement,
  type SettlementMethod,
} from '@mistri/shared';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheckBig, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Chip } from '@/features/bookings/components/chip';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import {
  commissionQueryKeys,
  useCreateSettlement,
  useDueCommissions,
  usePaymentAccounts,
} from '../hooks';
import {
  API_FIELD_TO_FORM,
  chosenCommissions,
  emptySettlementForm,
  isPayable,
  settlementFormSchema,
  sumAmounts,
  type SettlementFormValues,
} from '../schemas';

import { PayAccount } from './pay-account';

const isWallet = (method: SettlementMethod | null) =>
  method !== null && (MOBILE_WALLET_METHODS as readonly SettlementMethod[]).includes(method);

/** "বকেয়া পরিশোধ": choose dues, send the money to the platform, then give the TrxID. */
export function SettlementView() {
  const due = useDueCommissions();
  const accounts = usePaymentAccounts();
  const [done, setDone] = useState<Settlement | null>(null);

  // Next.js keeps a page you leave (hidden, state and all) and only runs effect cleanups. Without
  // this, coming back to pay the other dues would show the old "submitted" message again.
  useEffect(() => () => setDone(null), []);

  if (done) return <Submitted settlement={done} />;
  // Checked by data, not by status: a failed refetch must not throw away a half-filled form.
  if (!due.data || !accounts.data) {
    const failed = [due, accounts].filter((query) => query.isError);
    if (failed.length === 0) {
      return (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">বকেয়ার হিসাব আনা হচ্ছে…</span>
        </div>
      );
    }
    return (
      <ErrorState
        message={toApiError(failed[0]?.error).message}
        onRetry={() => failed.forEach((query) => void query.refetch())}
        retrying={failed.some((query) => query.isRefetching)}
      />
    );
  }

  const paymentAccounts = accounts.data;
  const payable = due.data.data.filter(isPayable);
  const waitingCount = due.data.data.length - payable.length;
  const methods = SETTLEMENT_METHODS.filter((method) => paymentAccounts[method] !== undefined);

  if (payable.length === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="পরিশোধ করার মতো বকেয়া নেই"
        description={
          waitingCount > 0
            ? 'আপনার পাঠানো টাকা অ্যাডমিন মিলিয়ে দেখছেন। যাচাই হলে বকেয়া "পরিশোধিত" হবে।'
            : 'এখন আপনার কোনো কমিশন বকেয়া নেই।'
        }
        action={
          <Button asChild variant="outline" className="h-10">
            <Link href="/commissions">কমিশনের তালিকা</Link>
          </Button>
        }
      />
    );
  }
  if (methods.length === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="এখন অনলাইনে পরিশোধ করা যাচ্ছে না"
        description="প্ল্যাটফর্মের কোনো পেমেন্ট অ্যাকাউন্ট দেওয়া নেই। অ্যাডমিনের সাথে যোগাযোগ করুন।"
      />
    );
  }
  return (
    <PayForm
      payable={payable}
      waitingCount={waitingCount}
      methods={methods}
      accounts={paymentAccounts}
      onDone={setDone}
    />
  );
}

function PayForm({
  payable,
  waitingCount,
  methods,
  accounts,
  onDone,
}: {
  payable: Commission[];
  waitingCount: number;
  methods: SettlementMethod[];
  accounts: PaymentAccounts;
  onDone: (settlement: Settlement) => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useCreateSettlement();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SettlementFormValues, unknown, CreateSettlementData>({
    resolver: zodResolver(settlementFormSchema(payable)),
    defaultValues: emptySettlementForm(payable.map((commission) => commission.id)),
    mode: 'onTouched',
  });
  const { control, formState } = form;
  const errors = formState.errors;
  const [commissionIds, method] = useWatch({ control, name: ['commissionIds', 'method'] });
  const amount = sumAmounts(chosenCommissions(payable, commissionIds));
  const wallet = isWallet(method);

  const submit = form.handleSubmit((body) => {
    setFormError(null);
    mutation.mutate(body, {
      onSuccess: onDone,
      onError: (error) => {
        const apiError = toApiError(error);
        if (
          apiError.code === 'COMMISSION_NOT_DUE' ||
          apiError.code === 'SETTLEMENT_AMOUNT_MISMATCH'
        ) {
          // The dues changed meanwhile (e.g. one was waived): show them as they are now.
          void queryClient.invalidateQueries({ queryKey: commissionQueryKeys.all });
        }
        if (apiError.code === 'TRX_ID_ALREADY_USED') {
          form.setError('trxId', { type: 'server', message: apiError.message });
          return;
        }
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = API_FIELD_TO_FORM[path.split('.')[0] ?? ''];
          if (field) {
            form.setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  });

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">১. কোন বকেয়া পরিশোধ করবেন</h2>
          <Controller
            control={control}
            name="commissionIds"
            render={({ field, fieldState }) => (
              <>
                <ul className="flex flex-col gap-2">
                  {payable.map((commission) => (
                    <li key={commission.id}>
                      <DueRow
                        commission={commission}
                        selected={field.value.includes(commission.id)}
                        onToggle={(selected) => {
                          field.onChange(
                            selected
                              ? [...field.value, commission.id]
                              : field.value.filter((id) => id !== commission.id),
                          );
                          field.onBlur();
                        }}
                      />
                    </li>
                  ))}
                </ul>
                <FieldMessage message={fieldState.error?.message} />
              </>
            )}
          />
          {waitingCount > 0 ? (
            <p className="text-muted-foreground">
              আরও {toBanglaDigits(waitingCount)}টি বকেয়ার টাকা আগেই পাঠিয়েছেন, সেগুলো{' '}
              {SETTLEMENT_STATUS_LABELS.PENDING}। আবার দিতে হবে না।
            </p>
          ) : null}
          <div className="flex items-center justify-between border-t pt-3">
            <span className="font-semibold">মোট পাঠাবেন</span>
            <span aria-live="polite" className="text-2xl font-bold text-destructive">
              {formatTaka(amount)}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">২. কোথায় পাঠাবেন</h2>
          <Controller
            control={control}
            name="method"
            render={({ field, fieldState }) => (
              <>
                <div role="group" aria-label="টাকা পাঠানোর মাধ্যম" className="flex flex-wrap gap-2">
                  {methods.map((value) => (
                    <Chip
                      key={value}
                      selected={field.value === value}
                      onClick={() => {
                        field.onChange(value);
                        field.onBlur();
                        // The sender number's rule depends on the method.
                        if (
                          form.getFieldState('senderAccount').isTouched ||
                          formState.isSubmitted
                        ) {
                          void form.trigger('senderAccount');
                        }
                      }}
                    >
                      {PAYMENT_METHOD_LABELS[value]}
                    </Chip>
                  ))}
                </div>
                <FieldMessage message={fieldState.error?.message} />
              </>
            )}
          />
          {method ? <PayAccount method={method} accounts={accounts} amount={amount} /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">৩. পাঠানোর তথ্য দিন</h2>
          <p className="text-muted-foreground">
            টাকা পাঠানোর পর যে মেসেজ আসে, সেখানে TrxID (ট্রানজ্যাকশন আইডি) থাকে। অ্যাডমিন এটা দিয়ে টাকা
            মিলিয়ে দেখবেন।
          </p>
          <FormField id="trxId" label="TrxID" error={errors.trxId?.message}>
            <Input
              id="trxId"
              placeholder="যেমন: 9A7B6C5D4E"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="h-11"
              aria-invalid={Boolean(errors.trxId)}
              aria-describedby={describedBy('trxId', errors.trxId?.message)}
              {...form.register('trxId')}
            />
          </FormField>
          <FormField
            id="senderAccount"
            label={wallet ? 'যে নম্বর থেকে পাঠিয়েছেন' : 'যে অ্যাকাউন্ট থেকে পাঠিয়েছেন'}
            error={errors.senderAccount?.message}
          >
            <Input
              id="senderAccount"
              inputMode={wallet ? 'tel' : 'text'}
              placeholder={
                method === 'ROCKET'
                  ? 'যেমন: ০১৭১২৩৪৫৬৭৮৯ (১২ সংখ্যা)'
                  : wallet
                    ? 'যেমন: ০১৭১২৩৪৫৬৭৮'
                    : 'ব্যাংক আর অ্যাকাউন্ট নম্বর'
              }
              autoComplete="off"
              className="h-11"
              aria-invalid={Boolean(errors.senderAccount)}
              aria-describedby={describedBy('senderAccount', errors.senderAccount?.message)}
              {...form.register('senderAccount')}
            />
          </FormField>
          <Controller
            control={control}
            name="proof"
            render={({ field, fieldState }) => (
              <PhotoField
                label="টাকা পাঠানোর স্ক্রিনশট (ইচ্ছা হলে)"
                hint="থাকলে অ্যাডমিন দ্রুত মিলিয়ে নিতে পারবেন।"
                purpose="PAYMENT_PROOF"
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
          <FormField id="note" label="নোট (ইচ্ছা হলে)" error={errors.note?.message}>
            <Textarea
              id="note"
              rows={2}
              placeholder="অ্যাডমিনকে কিছু জানাতে চাইলে লিখুন"
              aria-invalid={Boolean(errors.note)}
              aria-describedby={describedBy('note', errors.note?.message)}
              {...form.register('note')}
            />
          </FormField>
        </CardContent>
      </Card>

      <FormError message={formError} />
      <Button
        type="submit"
        size="lg"
        variant="action"
        className="h-11 w-full px-5 sm:w-fit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'পাঠানো হচ্ছে…' : `${formatTaka(amount)} পরিশোধের তথ্য জমা দিন`}
      </Button>
    </form>
  );
}

function FieldMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

function DueRow({
  commission,
  selected,
  onToggle,
}: {
  commission: Commission;
  selected: boolean;
  onToggle: (selected: boolean) => void;
}) {
  return (
    <label
      className={cn(
        'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
        selected ? 'border-primary bg-primary/10' : 'border-border',
      )}
    >
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-primary outline-none"
        checked={selected}
        onChange={(event) => onToggle(event.target.checked)}
      />
      <span className="flex flex-1 flex-col">
        <span className="font-semibold">{commission.skill.nameBn}</span>
        <span className="text-muted-foreground">
          {commission.bookingNo} · {formatDate(commission.confirmedAt)}
        </span>
        {commission.settlementStatus === 'REJECTED' ? (
          <span className="text-destructive">আগের পরিশোধ {SETTLEMENT_STATUS_LABELS.REJECTED}</span>
        ) : null}
      </span>
      <span className="font-semibold">{formatTaka(commission.amount)}</span>
    </label>
  );
}

function Submitted({ settlement }: { settlement: Settlement }) {
  return (
    <Card>
      <CardContent role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheckBig className="size-12 text-primary" strokeWidth={1.5} aria-hidden />
        <h2 className="text-lg font-semibold">পরিশোধের তথ্য জমা হয়েছে</h2>
        <p className="max-w-md text-muted-foreground">
          {PAYMENT_METHOD_LABELS[settlement.method]}-এ {formatTaka(settlement.amount)}, TrxID{' '}
          {settlement.trxId}। অ্যাডমিন টাকা মিলিয়ে নিলে বকেয়াগুলো &quot;পরিশোধিত&quot; হবে। ততক্ষণ
          সেগুলো &quot;{SETTLEMENT_STATUS_LABELS.PENDING}&quot; দেখাবে।
        </p>
        <Button asChild size="lg" className="h-11 px-5">
          <Link href="/commissions">কমিশনের তালিকায় ফিরুন</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
