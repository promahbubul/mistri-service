'use client';

import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@mistri/shared';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

/** Throws (instead of failing quietly) where `clipboard` is missing: plain http pages. */
async function copyTrxId(trxId: string) {
  await navigator.clipboard.writeText(trxId);
}

/** The TrxID to look for in our own account, with a copy button. */
export function TrxIdBox({ method, trxId }: { method: PaymentMethod; trxId: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-muted p-3">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{PAYMENT_METHOD_LABELS[method]} TrxID</p>
        {/* English digits, exactly as the payment app shows it. */}
        <p className="font-mono text-lg font-semibold break-all">{trxId}</p>
      </div>
      <Button
        variant="outline"
        className="h-10"
        aria-label="TrxID কপি করুন"
        onClick={() => {
          copyTrxId(trxId).then(
            () => toast.success('TrxID কপি হয়েছে'),
            () => toast.error('কপি করা যায়নি, TrxID দেখে লিখুন'),
          );
        }}
      >
        <Copy aria-hidden />
        কপি
      </Button>
    </div>
  );
}
