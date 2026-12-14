'use client';

import {
  MOBILE_WALLET_ACCOUNT_TYPES,
  MOBILE_WALLET_ACCOUNT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_METHODS,
  type PaymentAccounts,
  type SettlementMethod,
} from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Chip } from '@/features/bookings/components/chip';
import { usePaymentAccounts } from '@/features/commissions/hooks';
import { toApiError } from '@/lib/api-error';

import { useSavePaymentAccount } from '../hooks';
import {
  accountFields,
  parseAccount,
  toAccountValues,
  type AccountField,
  type AccountValues,
} from '../payment-accounts';

const LABELS: Record<AccountField, string> = {
  number: 'অ্যাকাউন্ট নম্বর',
  type: 'অ্যাকাউন্টের ধরন',
  bankName: 'ব্যাংকের নাম',
  branch: 'শাখা',
  accountName: 'অ্যাকাউন্টের নাম',
  accountNumber: 'অ্যাকাউন্ট নম্বর',
  routingNumber: 'রাউটিং নম্বর (না দিলেও চলবে)',
};

/** Where workers send their commission: one account per method, changed one at a time. */
export function PaymentAccountsCard() {
  const accounts = usePaymentAccounts();
  if (!accounts.data) {
    return accounts.isError ? (
      <ErrorState
        message={toApiError(accounts.error).message}
        onRetry={() => void accounts.refetch()}
        retrying={accounts.isRefetching}
      />
    ) : (
      <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
        <span className="sr-only">অ্যাকাউন্টের তথ্য আনা হচ্ছে…</span>
      </div>
    );
  }
  const saved = accounts.data;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">কমিশন নেওয়ার অ্যাকাউন্ট</h2>
          <p className="text-sm text-muted-foreground">
            মিস্ত্রীরা বকেয়া পরিশোধের সময় এই অ্যাকাউন্টগুলো দেখেন আর এখানেই টাকা পাঠান।
          </p>
        </div>
        <ul className="flex flex-col divide-y">
          {SETTLEMENT_METHODS.map((method) => (
            <li key={method} className="py-4 first:pt-0 last:pb-0">
              <AccountRow method={method} saved={saved} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

type Mode = 'view' | 'edit' | 'turn-off';

function AccountRow({ method, saved }: { method: SettlementMethod; saved: PaymentAccounts }) {
  const [mode, setMode] = useState<Mode>('view');
  const label = PAYMENT_METHOD_LABELS[method];
  const active = saved[method] !== undefined;
  const close = () => setMode('view');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{label}</h3>
        <span className={active ? 'text-sm text-primary' : 'text-sm text-muted-foreground'}>
          {active ? 'চালু' : 'বন্ধ'}
        </span>
      </div>
      <FormDialog
        open={mode === 'edit'}
        onOpenChange={(next) => !next && close()}
        title={`${label} অ্যাকাউন্ট ${active ? 'বদলান' : 'যোগ করুন'}`}
        description="মিস্ত্রীরা বকেয়া পরিশোধের সময় এই তথ্য দেখে টাকা পাঠাবেন।"
      >
        {mode === 'edit' ? <AccountForm method={method} saved={saved} onClose={close} /> : null}
      </FormDialog>
      <FormDialog
        open={mode === 'turn-off'}
        onOpenChange={(next) => !next && close()}
        title={`${label} অ্যাকাউন্ট বন্ধ করবেন?`}
      >
        {mode === 'turn-off' ? (
          <TurnOff
            method={method}
            last={Object.values(saved).filter(Boolean).length === 1}
            onClose={close}
          />
        ) : null}
      </FormDialog>
      {active ? (
        <AccountDetails method={method} values={toAccountValues(method, saved)} />
      ) : (
        <p className="text-sm text-muted-foreground">
          অ্যাকাউন্ট দেওয়া নেই, তাই মিস্ত্রীরা এই মাধ্যমটা দেখতে পান না।
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="h-10 px-4"
          aria-label={`${label} অ্যাকাউন্ট ${active ? 'বদলান' : 'যোগ করুন'}`}
          onClick={() => setMode('edit')}
        >
          {active ? 'বদলান' : 'যোগ করুন'}
        </Button>
        {active ? (
          <Button
            variant="destructive"
            className="h-10 px-4"
            aria-label={`${label} বন্ধ করুন`}
            onClick={() => setMode('turn-off')}
          >
            বন্ধ করুন
          </Button>
        ) : null}
      </div>
    </div>
  );
}

const walletTypeLabel = (value: string) => {
  const type = MOBILE_WALLET_ACCOUNT_TYPES.find((name) => name === value);
  return type ? MOBILE_WALLET_ACCOUNT_TYPE_LABELS[type] : value;
};

function AccountDetails({ method, values }: { method: SettlementMethod; values: AccountValues }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {accountFields(method).map((field) => {
        const value = values[field];
        if (!value) return null;
        return (
          <div key={field} className="min-w-0">
            <dt className="text-sm text-muted-foreground">
              {field === 'routingNumber' ? 'রাউটিং নম্বর' : LABELS[field]}
            </dt>
            <dd className="font-medium break-words">
              {field === 'type' ? walletTypeLabel(value) : value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * Type the account, then read it once more before saving: with a wrong number the workers' money
 * goes to a stranger.
 */
function AccountForm({
  method,
  saved,
  onClose,
}: {
  method: SettlementMethod;
  saved: PaymentAccounts;
  onClose: () => void;
}) {
  const save = useSavePaymentAccount();
  const [values, setValues] = useState(() => toAccountValues(method, saved));
  const [errors, setErrors] = useState<AccountValues>({});
  const [checked, setChecked] = useState<PaymentAccounts | null>(null);
  const label = PAYMENT_METHOD_LABELS[method];

  const change = (field: AccountField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!checked) {
      const parsed = parseAccount(method, values);
      if (parsed.ok) setChecked(parsed.accounts);
      else setErrors(parsed.errors);
      return;
    }
    save.mutate(
      { method, change: checked },
      {
        onSuccess: () => {
          toast.success(`${label} অ্যাকাউন্ট সংরক্ষণ হয়েছে`);
          onClose();
        },
      },
    );
  };

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      {checked ? (
        <div className="flex flex-col gap-3 rounded-lg bg-action/15 p-3">
          <p className="font-semibold">আরেকবার মিলিয়ে দেখুন। নম্বর ভুল হলে টাকা অন্যের কাছে যাবে।</p>
          <AccountDetails method={method} values={toAccountValues(method, checked)} />
        </div>
      ) : (
        accountFields(method).map((field) => {
          const id = `${method}-${field}`;
          const error = errors[field];
          if (field === 'type') {
            return (
              <div key={field} className="flex flex-col gap-1.5">
                <p id={id} className="text-sm font-medium">
                  {LABELS.type}
                </p>
                <div
                  role="group"
                  aria-labelledby={id}
                  aria-describedby={describedBy(id, error)}
                  className="flex flex-wrap gap-2"
                >
                  {MOBILE_WALLET_ACCOUNT_TYPES.map((type) => (
                    <Chip
                      key={type}
                      selected={values.type === type}
                      onClick={() => change('type', type)}
                    >
                      {MOBILE_WALLET_ACCOUNT_TYPE_LABELS[type]}
                    </Chip>
                  ))}
                </div>
                {error ? (
                  <p id={`${id}-error`} className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            );
          }
          const numeric = field !== 'bankName' && field !== 'branch' && field !== 'accountName';
          const hint =
            field !== 'number'
              ? undefined
              : method === 'ROCKET'
                ? 'রকেটের ১২ সংখ্যার নম্বর'
                : '১১ সংখ্যার মোবাইল নম্বর';
          return (
            <FormField key={field} id={id} label={LABELS[field]} error={error} hint={hint}>
              <Input
                id={id}
                inputMode={numeric ? 'numeric' : undefined}
                autoComplete="off"
                className="h-11"
                value={values[field] ?? ''}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy(id, error, hint)}
                onChange={(event) => change(field, event.target.value)}
              />
            </FormField>
          );
        })
      )}
      <FormError message={save.isError ? toApiError(save.error).message : null} />
      <div className="flex flex-wrap gap-2">
        {/* Keyed, so a double click on the first button cannot also press the second. */}
        <Button
          key={checked ? 'save' : 'check'}
          type="submit"
          size="lg"
          className="h-11 px-5"
          disabled={save.isPending}
        >
          {save.isPending ? 'জমা হচ্ছে…' : checked ? 'ঠিক আছে, সংরক্ষণ করুন' : 'পরের ধাপ'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 px-5"
          disabled={save.isPending}
          onClick={() => {
            save.reset();
            if (checked) setChecked(null);
            else onClose();
          }}
        >
          {checked ? 'ঠিক করুন' : 'বাতিল'}
        </Button>
      </div>
    </form>
  );
}

function TurnOff({
  method,
  last,
  onClose,
}: {
  method: SettlementMethod;
  last: boolean;
  onClose: () => void;
}) {
  const save = useSavePaymentAccount();
  const label = PAYMENT_METHOD_LABELS[method];
  return (
    <div className="flex flex-col gap-3">
      <p>
        {last
          ? 'এটাই শেষ চালু অ্যাকাউন্ট। বন্ধ করলে মিস্ত্রীরা বকেয়া পরিশোধই করতে পারবেন না। '
          : `বন্ধ করলে মিস্ত্রীরা আর ${label} অ্যাকাউন্টটা দেখতে পাবেন না। `}
        অ্যাকাউন্টের তথ্য মুছে যাবে, আবার চালু করতে নতুন করে লিখতে হবে।
      </p>
      <FormError message={save.isError ? toApiError(save.error).message : null} />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          size="lg"
          className="h-11 px-5"
          disabled={save.isPending}
          onClick={() =>
            save.mutate(
              { method, change: undefined },
              {
                onSuccess: () => {
                  toast.success(`${label} অ্যাকাউন্ট বন্ধ হয়েছে`);
                  onClose();
                },
              },
            )
          }
        >
          {save.isPending ? 'জমা হচ্ছে…' : 'হ্যাঁ, বন্ধ করুন'}
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="h-11 px-5"
          disabled={save.isPending}
          onClick={onClose}
        >
          ফিরে যান
        </Button>
      </div>
    </div>
  );
}
