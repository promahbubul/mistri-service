'use client';

import { Copy } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

/** A new account's password, shown once. `children` are the buttons next to "কপি করুন". */
export function TemporaryPassword({
  password,
  children,
}: {
  password: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">অস্থায়ী পাসওয়ার্ড</p>
        <p className="rounded-lg bg-primary/10 p-3 font-mono text-2xl font-semibold tracking-wider break-all select-all">
          {password}
        </p>
      </div>
      <p className="text-sm">
        এটা <strong>একবারই দেখা যাবে</strong>। ফোনে বলে দিন; প্রথম লগইনে নতুন পাসওয়ার্ড বানাতে হবে।
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="h-11 px-4"
          onClick={() =>
            // `clipboard` is missing on plain http pages, so the call sits inside the promise.
            void Promise.resolve()
              .then(() => navigator.clipboard.writeText(password))
              .then(() => toast.success('পাসওয়ার্ড কপি হয়েছে'))
              .catch(() => toast.error('কপি করা যায়নি, দেখে লিখে নিন'))
          }
        >
          <Copy aria-hidden />
          কপি করুন
        </Button>
        {children}
      </div>
    </div>
  );
}
