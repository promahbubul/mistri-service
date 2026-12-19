'use client';

import { formatPhoneLocal, type AdminCreateWorkerResponse } from '@/contracts';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { TemporaryPassword } from '@/components/feedback/temporary-password';
import { DetailSheet } from '@/components/layout/detail-sheet';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

import { useCreateAdminWorker } from '../hooks';

import { WorkerForm } from './worker-form';

/** "নতুন মিস্ত্রী": the staff apply for someone at the office. The worker still needs approval. */
export function NewWorkerView() {
  const router = useRouter();
  const create = useCreateAdminWorker();
  const [created, setCreated] = useState<AdminCreateWorkerResponse | null>(null);

  // Next.js keeps left pages in memory; the password must not stay there.
  useEffect(() => () => setCreated(null), []);

  return (
    <div className="flex w-full flex-col gap-4">
      <Link
        href="/admin/workers"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব মিস্ত্রী
      </Link>
      <h1 className="text-2xl font-bold">নতুন মিস্ত্রী</h1>
      <DetailSheet className="max-w-4xl">
        {created ? (
          <Created created={created} />
        ) : (
          <WorkerForm
            pending={create.isPending}
            onCancel={() => router.push('/admin/workers')}
            onSave={(body, { onSuccess, onError }) =>
              create.mutate(body, {
                onSuccess: (data) => {
                  setCreated(data);
                  create.reset();
                  onSuccess();
                },
                onError,
              })
            }
            onDone={() => window.scrollTo({ top: 0 })}
          />
        )}
      </DetailSheet>
    </div>
  );
}

function Created({ created }: { created: AdminCreateWorkerResponse }) {
  const { worker, temporaryPassword } = created;
  const open = (
    <Button asChild className="h-11 w-fit px-5">
      <Link href={`/admin/workers/${worker.id}`}>আবেদন দেখুন</Link>
    </Button>
  );
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <p>
          <strong>{worker.name}</strong> ({formatPhoneLocal(worker.phone)}) যোগ হয়েছেন। যাচাই করে
          অনুমোদন দিলে তিনি কাজ নিতে পারবেন।
        </p>
        {temporaryPassword ? (
          <TemporaryPassword password={temporaryPassword}>{open}</TemporaryPassword>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              আগের গ্রাহক অ্যাকাউন্ট, তাই পাসওয়ার্ড বদলায়নি। আবার লগইন করলে মিস্ত্রীর পাতা দেখবেন।
            </p>
            {open}
          </>
        )}
      </CardContent>
    </Card>
  );
}
