'use client';

import { isStaff, ROLE_LABELS, type AuthUser } from '@/contracts';
import { Camera, Loader2, Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatPhoneLocal, toBanglaDigits } from '@/lib/format';

import { useUpdatePhoto } from '../hooks';

import { NameForm } from './name-form';

/** Who is signed in. The photo and the name can be changed on the spot. */
export function ProfileCard({ user }: { user: AuthUser }) {
  const [editing, setEditing] = useState(false);
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <Photo src={user.avatarUrl} name={user.name ?? ''} />
          {editing ? null : (
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
              <p className="text-lg font-semibold break-words">{user.name ?? 'নাম দেওয়া হয়নি'}</p>
              <Button variant="outline" className="h-10" onClick={() => setEditing(true)}>
                <Pencil aria-hidden />
                নাম বদলান
              </Button>
            </div>
          )}
        </div>
        {editing ? <NameForm name={user.name ?? ''} onClose={() => setEditing(false)} /> : null}
        <dl className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <DetailRow label="মোবাইল নম্বর" value={toBanglaDigits(formatPhoneLocal(user.phone))} />
          <DetailRow label="অ্যাকাউন্ট খুলেছেন" value={formatDate(user.createdAt)} />
          {isStaff(user.role) ? <DetailRow label="রোল" value={ROLE_LABELS[user.role]} /> : null}
        </dl>
        {isStaff(user.role) ? null : (
          <p className="text-muted-foreground">
            নম্বর বদলাতে বা অ্যাকাউন্ট মুছতে চাইলে সাপোর্টে যোগাযোগ করুন।
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Photo({ src, name }: { src: string | null; name: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const update = useUpdatePhoto();
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <Avatar src={src} name={name} className="size-20 text-3xl" />
        {update.isPending ? (
          <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-foreground/55 text-background">
            <Loader2 className="size-6 animate-spin" aria-hidden />
          </span>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="আপনার ছবি"
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          update.mutate(file, {
            onSuccess: () => toast.success('ছবি বদলানো হয়েছে'),
            onError: (error) => toast.error(toApiError(error).message),
          });
        }}
      />
      <Button
        variant="outline"
        className="h-10"
        disabled={update.isPending}
        onClick={() => inputRef.current?.click()}
      >
        <Camera aria-hidden />
        {update.isPending ? 'আপলোড হচ্ছে…' : src ? 'ছবি বদলান' : 'ছবি দিন'}
      </Button>
    </div>
  );
}
