'use client';

import type { WorkerCertificateResponse } from '@/contracts';
import { EyeOff, GraduationCap } from 'lucide-react';
import { useEffect, useState } from 'react';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';

import { useViewCertificate } from '../hooks';

const MIN_VISIBLE_MS = 60_000;

/** An engineer's degree certificate: hidden until asked for, like the NID (every look is audited). */
export function CertificatePanel({ workerId }: { workerId: string }) {
  const view = useViewCertificate();
  const [certificate, setCertificate] = useState<WorkerCertificateResponse | null>(null);

  useEffect(() => () => setCertificate(null), []);
  useEffect(() => {
    if (!certificate) return;
    const left = Math.max(Date.parse(certificate.expiresAt) - Date.now(), MIN_VISIBLE_MS);
    const timer = setTimeout(() => setCertificate(null), left);
    return () => clearTimeout(timer);
  }, [certificate]);

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <GraduationCap className="size-5 text-primary" aria-hidden />
          ডিগ্রির সার্টিফিকেট
        </h2>
        {certificate ? (
          <>
            <a href={certificate.url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private, short-lived link */}
              <img
                src={certificate.url}
                alt="ডিগ্রির সার্টিফিকেট"
                referrerPolicy="no-referrer"
                className="max-h-96 w-full rounded-lg border bg-muted object-contain"
              />
            </a>
            <p className="text-sm text-muted-foreground">
              ছবিতে চাপলে বড় করে দেখা যাবে। কিছুক্ষণ পর নিজে থেকে লুকিয়ে যাবে।
            </p>
            <Button
              variant="outline"
              className="h-10 w-fit px-4"
              onClick={() => setCertificate(null)}
            >
              <EyeOff aria-hidden />
              লুকান
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              সার্টিফিকেট ব্যক্তিগত তথ্য। প্রতিবার দেখাটা আপনার নামে রেকর্ড হয়।
            </p>
            <FormError message={view.isError ? toApiError(view.error).message : null} />
            <Button
              variant="outline"
              className="h-10 w-fit px-4"
              disabled={view.isPending}
              onClick={() =>
                view.mutate(workerId, {
                  onSuccess: (data) => {
                    setCertificate(data);
                    view.reset();
                  },
                })
              }
            >
              {view.isPending ? 'আনা হচ্ছে…' : 'সার্টিফিকেট দেখুন'}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
