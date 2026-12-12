'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  MOBILE_WALLET_METHODS,
  PAYMENT_METHOD_LABELS,
  type Order,
  type PaymentAccounts,
} from '@mistri/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Chip } from '@/features/bookings/components/chip';
import { PayAccount } from '@/features/commissions/components/pay-account';
import { usePaymentAccounts } from '@/features/commissions/hooks';
import { toApiError } from '@/lib/api-error';

import { useResubmitPayment } from '../hooks';
import { RESUBMIT_FIELDS, resubmitSchema, toResubmitBody, type ResubmitValues } from '../orders';

import { WalletFields, type Wallet } from './wallet-fields';

/** The admin found no money for the TrxID: say so, and take a new one. */
export function ResubmitPayment({ order }: { order: Order }) {
  const accounts = usePaymentAccounts();
  const wallets = MOBILE_WALLET_METHODS.filter((method) => accounts.data?.[method] !== undefined);
  return (
    <Card className="border-destructive">
      <CardContent className="flex flex-col gap-4">
        <div role="alert" className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-destructive">আপনার টাকা মেলেনি</h2>
          <p>
            {PAYMENT_METHOD_LABELS[order.paymentMethod]} TrxID <strong>{order.trxId}</strong> দিয়ে
            অ্যাডমিন কোনো টাকা খুঁজে পাননি।
          </p>
          <p>
            TrxID ভুল লিখে থাকলে ঠিকটা দিন, আবার টাকা পাঠাতে হবে না। বুঝতে না পারলে{' '}
            <Link href="/contact" className="font-medium underline underline-offset-4">
              আমাদের সাথে যোগাযোগ করুন
            </Link>
            ।
          </p>
        </div>
        {accounts.isPending ? (
          <div aria-busy className="h-40 animate-pulse rounded-lg bg-muted">
            <span className="sr-only">লোড হচ্ছে…</span>
          </div>
        ) : !accounts.data ? (
          <ErrorState
            message={toApiError(accounts.error).message}
            onRetry={() => void accounts.refetch()}
            retrying={accounts.isRefetching}
          />
        ) : wallets.length === 0 ? (
          <p className="text-muted-foreground">এখন মোবাইলে টাকা নেওয়া বন্ধ আছে।</p>
        ) : (
          <ResubmitForm order={order} accounts={accounts.data} wallets={wallets} />
        )}
      </CardContent>
    </Card>
  );
}

function ResubmitForm({
  order,
  accounts,
  wallets,
}: {
  order: Order;
  accounts: PaymentAccounts;
  wallets: Wallet[];
}) {
  const resubmit = useResubmitPayment(order.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ResubmitValues>({
    resolver: zodResolver(resubmitSchema),
    defaultValues: {
      paymentMethod: wallets.find((method) => method === order.paymentMethod) ?? wallets[0],
      trxId: '',
      senderAccount: '',
      proof: null,
    },
    mode: 'onTouched',
  });
  const { control, formState } = form;
  const errors = formState.errors;
  const wallet = useWatch({ control, name: 'paymentMethod' });

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    resubmit.mutate(toResubmitBody(values), {
      onError: (error) => {
        const apiError = toApiError(error);
        if (apiError.code === 'TRX_ID_ALREADY_USED') {
          form.setError('trxId', { type: 'server', message: apiError.message });
          return;
        }
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = RESUBMIT_FIELDS[path.split('.')[0] ?? ''];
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
      <Controller
        control={control}
        name="paymentMethod"
        render={({ field, fieldState }) => (
          <div className="flex flex-col gap-2">
            <div role="group" aria-label="টাকা দেওয়ার মাধ্যম" className="flex flex-wrap gap-2">
              {wallets.map((value) => (
                <Chip
                  key={value}
                  selected={field.value === value}
                  onClick={() => {
                    field.onChange(value);
                    // The sender number's rule depends on the method.
                    if (errors.senderAccount) void form.trigger('senderAccount');
                  }}
                >
                  {PAYMENT_METHOD_LABELS[value]}
                </Chip>
              ))}
            </div>
            <FormError message={fieldState.error?.message} />
          </div>
        )}
      />
      <details>
        <summary className="flex min-h-11 w-fit cursor-pointer items-center font-medium text-primary underline underline-offset-4">
          এখনো টাকা পাঠাননি? নম্বর দেখুন
        </summary>
        <PayAccount method={wallet} accounts={accounts} amount={order.total} />
      </details>
      <Controller
        control={control}
        name="proof"
        render={({ field }) => (
          <WalletFields
            wallet={wallet}
            trxId={form.register('trxId')}
            senderAccount={form.register('senderAccount')}
            proof={field}
            errors={{
              trxId: errors.trxId?.message,
              senderAccount: errors.senderAccount?.message,
              proof: errors.proof?.message,
            }}
          />
        )}
      />
      <FormError message={formError} />
      <Button
        type="submit"
        variant="action"
        className="h-11 w-full px-5 sm:w-fit"
        disabled={resubmit.isPending}
      >
        {resubmit.isPending ? 'পাঠানো হচ্ছে…' : 'নতুন TrxID পাঠান'}
      </Button>
    </form>
  );
}
