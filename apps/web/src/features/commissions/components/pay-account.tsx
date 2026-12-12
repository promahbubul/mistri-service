'use client';

import {
  MOBILE_WALLET_ACCOUNT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  toBanglaDigits,
  type PaymentAccounts,
  type SettlementMethod,
} from '@mistri/shared';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

/** What to do in the wallet app for each kind of receiving account. */
const WALLET_STEPS = {
  PERSONAL: 'অ্যাপ থেকে "Send Money" করুন',
  AGENT: 'অ্যাপ থেকে "Cash Out" করুন',
  MERCHANT: 'অ্যাপ থেকে "Payment" করুন',
} as const;

const box = 'flex flex-col gap-2 rounded-lg bg-primary/10 p-4';

/** Throws (instead of failing quietly) where `clipboard` is missing: plain http pages. */
async function copy(value: string) {
  await navigator.clipboard.writeText(value);
}

/** Copies the number in English digits, which is what payment apps expect. */
function CopyButton({ value }: { value: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-10 w-fit"
      onClick={() => {
        copy(value).then(
          () => toast.success('নম্বর কপি হয়েছে'),
          () => toast.error('কপি করা যায়নি, নম্বরটা দেখে লিখুন'),
        );
      }}
    >
      <Copy aria-hidden />
      নম্বর কপি করুন
    </Button>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}

/** The platform's account for the chosen method, and how much to send there. */
export function PayAccount({
  method,
  accounts,
  amount,
}: {
  method: SettlementMethod;
  accounts: PaymentAccounts;
  amount: number;
}) {
  const label = PAYMENT_METHOD_LABELS[method];
  const send = `${formatTaka(amount)} পাঠান`;

  if (method === 'BANK_TRANSFER') {
    const bank = accounts.BANK_TRANSFER;
    if (!bank) return null;
    return (
      <div className={box}>
        <p className="font-semibold">এই অ্যাকাউন্টে {send}</p>
        <dl className="flex flex-col gap-1">
          <Line label="ব্যাংক" value={bank.bankName} />
          <Line label="শাখা" value={bank.branch} />
          <Line label="অ্যাকাউন্টের নাম" value={bank.accountName} />
          <Line label="অ্যাকাউন্ট নম্বর" value={bank.accountNumber} />
          {bank.routingNumber ? <Line label="রাউটিং নম্বর" value={bank.routingNumber} /> : null}
        </dl>
        <CopyButton value={bank.accountNumber} />
      </div>
    );
  }

  const wallet = accounts[method];
  if (!wallet) return null;
  const number = formatPhoneLocal(wallet.number);
  return (
    <div className={box}>
      <p className="font-semibold">
        {label} নম্বরে {send}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-2xl font-bold text-primary">{toBanglaDigits(number)}</span>
        <CopyButton value={number} />
      </div>
      <p className="text-muted-foreground">
        {MOBILE_WALLET_ACCOUNT_TYPE_LABELS[wallet.type]} · {label} {WALLET_STEPS[wallet.type]}
      </p>
    </div>
  );
}
