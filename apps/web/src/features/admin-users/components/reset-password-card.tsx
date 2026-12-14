'use client';

import { formatPhoneLocal } from '@/contracts';
import { Copy, KeyRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';

import { useResetPassword } from '../hooks';

/** Throws (instead of failing quietly) where `clipboard` is missing: plain http pages. */
async function copy(password: string) {
  await navigator.clipboard.writeText(password);
  toast.success('পাসওয়ার্ড কপি হয়েছে');
}

/**
 * For someone who called support about a forgotten password. The temporary password is only in
 * this component, and goes away with it (Next.js keeps left pages in memory).
 */
export function ResetPasswordCard({
  userId,
  name,
  phone,
  bare = false,
}: {
  /** The account, not the worker. */
  userId: string;
  name: string | null;
  /** The account's own number, to compare with the caller's. */
  phone: string | null;
  /** Inside a window that already has the title: no card and no heading. */
  bare?: boolean;
}) {
  const reset = useResetPassword();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState<string | null>(null);

  useEffect(
    () => () => {
      setPassword(null);
      setAsking(false);
    },
    [],
  );

  const body = (
    <>
      {password ? (
        <>
          <div role="status" className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">অস্থায়ী পাসওয়ার্ড</p>
            <p className="rounded-lg bg-primary/10 p-3 font-mono text-2xl font-semibold tracking-wider break-all select-all">
              {password}
            </p>
          </div>
          <p className="text-sm">
            এটা <strong>একবারই দেখা যাবে</strong>। {name || 'ইউজার'}-কে ফোনে বলে দিন, ছোট আর বড়
            হাতের অক্ষর আলাদা করে। এটা দিয়ে লগইন করলে নতুন পাসওয়ার্ড বানাতে হবে।
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-11 px-4"
              onClick={() =>
                void copy(password).catch(() => toast.error('কপি করা যায়নি, দেখে লিখে নিন'))
              }
            >
              <Copy aria-hidden />
              কপি করুন
            </Button>
            <Button className="h-11 px-5" onClick={() => setPassword(null)}>
              হয়ে গেছে
            </Button>
          </div>
        </>
      ) : asking ? (
        <div role="group" aria-label="পাসওয়ার্ড রিসেট নিশ্চিত করা" className="flex flex-col gap-3">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>
              কলটা {phone ? <strong>{formatPhoneLocal(phone)}</strong> : 'অ্যাকাউন্টের নিজের'} নম্বর
              থেকেই এসেছে কি না মিলিয়ে নিন।
            </li>
            <li>পুরোনো পাসওয়ার্ড আর চলবে না, সব ফোন ও ব্রাউজার থেকে লগআউট হয়ে যাবে।</li>
          </ul>
          <FormError message={reset.isError ? toApiError(reset.error).message : null} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              className="h-11 px-4"
              disabled={reset.isPending}
              onClick={() =>
                reset.mutate(userId, {
                  onSuccess: (temporaryPassword) => {
                    setPassword(temporaryPassword);
                    setAsking(false);
                    reset.reset();
                  },
                })
              }
            >
              {reset.isPending ? 'রিসেট হচ্ছে…' : 'হ্যাঁ, রিসেট করুন'}
            </Button>
            <Button
              variant="outline"
              className="h-11 px-4"
              autoFocus
              disabled={reset.isPending}
              onClick={() => {
                setAsking(false);
                reset.reset();
              }}
            >
              থাক
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{name || 'এই ইউজার'}</span> পাসওয়ার্ড ভুলে
            গিয়ে সাপোর্টে কল করলে এখান থেকে একটা অস্থায়ী পাসওয়ার্ড বানিয়ে দিন।
          </p>
          <Button variant="outline" className="h-11 w-fit px-4" onClick={() => setAsking(true)}>
            পাসওয়ার্ড রিসেট করুন
          </Button>
        </>
      )}
    </>
  );
  if (bare) return <div className="flex flex-col gap-3">{body}</div>;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <KeyRound className="size-5 text-primary" aria-hidden />
          পাসওয়ার্ড রিসেট
        </h2>
        {body}
      </CardContent>
    </Card>
  );
}
