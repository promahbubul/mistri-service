'use client';

import type { WorkerNidResponse } from '@mistri/shared';
import { EyeOff, IdCard } from 'lucide-react';
import { useEffect, useState } from 'react';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';

import { useViewNid } from '../hooks';

const MIN_VISIBLE_MS = 60_000;

/**
 * The NID stays hidden until asked for, because every look is recorded. It goes away again when
 * the image links expire and when the admin leaves the page (Next.js keeps left pages in memory).
 */
export function NidPanel({ workerId, workerName }: { workerId: string; workerName: string }) {
  const view = useViewNid();
  const [nid, setNid] = useState<WorkerNidResponse | null>(null);

  useEffect(() => () => setNid(null), []);
  useEffect(() => {
    if (!nid) return;
    // At least a minute, in case this computer's clock is ahead of the server's.
    const left = Math.max(Date.parse(nid.expiresAt) - Date.now(), MIN_VISIBLE_MS);
    const timer = setTimeout(() => setNid(null), left);
    return () => clearTimeout(timer);
  }, [nid]);

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <IdCard className="size-5 text-primary" aria-hidden />
          জাতীয় পরিচয়পত্র (NID)
        </h2>
        {nid ? (
          <>
            <p>
              <span className="block text-sm text-muted-foreground">NID নম্বর</span>
              <span className="font-mono text-lg font-semibold break-all">{nid.nidNumber}</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <NidImage url={nid.frontUrl} label="সামনের দিক" />
              <NidImage url={nid.backUrl} label="পেছনের দিক" />
            </div>
            <p className="text-sm text-muted-foreground">
              আবেদনে নাম &quot;{workerName}&quot;। ছবিতে চাপলে বড় করে দেখা যাবে। কিছুক্ষণ পর NID নিজে
              থেকে লুকিয়ে যাবে।
            </p>
            <Button variant="outline" className="h-10 w-fit px-4" onClick={() => setNid(null)}>
              <EyeOff aria-hidden />
              লুকান
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              NID ব্যক্তিগত তথ্য। যাচাইয়ের দরকার হলেই দেখুন, প্রতিবার দেখাটা আপনার নামে রেকর্ড হয়।
            </p>
            <FormError message={view.isError ? toApiError(view.error).message : null} />
            <Button
              variant="outline"
              className="h-10 w-fit px-4"
              disabled={view.isPending}
              onClick={() =>
                view.mutate(workerId, {
                  onSuccess: (data) => {
                    setNid(data);
                    view.reset();
                  },
                })
              }
            >
              {view.isPending ? 'আনা হচ্ছে…' : 'NID দেখুন'}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function NidImage({ url, label }: { url: string; label: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex flex-col gap-1">
      <span className="text-sm text-muted-foreground">{label}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private, short-lived link */}
      <img
        src={url}
        alt={`NID-এর ${label}`}
        referrerPolicy="no-referrer"
        className="aspect-[8/5] w-full rounded-lg border bg-muted object-contain"
      />
    </a>
  );
}
