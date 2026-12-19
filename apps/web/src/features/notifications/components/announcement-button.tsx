'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_AUDIENCES,
  NOTIFICATION_BODY_MAX_LENGTH,
  sendAnnouncementBodySchema,
  toBanglaDigits,
  type SendAnnouncementBody,
} from '@/contracts';
import { Megaphone } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { applyApiError } from '@/features/auth/errors';
import { useMe } from '@/features/auth/hooks';
import { Chip } from '@/features/bookings/components/chip';

import { useAnnounce } from '../hooks';

/** "সবাইকে নোটিশ", for the admin only: a manager does not get the button. */
export function AnnouncementButton() {
  const [open, setOpen] = useState(false);
  if (useMe().data?.role !== 'ADMIN') return null;
  return (
    <>
      <Button className="h-11 px-5" onClick={() => setOpen(true)}>
        <Megaphone aria-hidden />
        সবাইকে নোটিশ
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="সবাইকে নোটিশ"
        description="অ্যাপে আর ওয়েবসাইটের নোটিফিকেশনে যাবে, SMS যাবে না।"
      >
        <AnnouncementForm onClose={() => setOpen(false)} />
      </FormDialog>
    </>
  );
}

/** Write, read it once more, then send: a sent notice cannot be taken back. */
function AnnouncementForm({ onClose }: { onClose: () => void }) {
  const send = useAnnounce();
  const [ready, setReady] = useState<SendAnnouncementBody | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SendAnnouncementBody>({
    resolver: zodResolver(sendAnnouncementBodySchema),
    defaultValues: { audience: 'ALL', title: '', message: '' },
  });
  const { errors } = form.formState;

  if (ready) {
    const submit = () =>
      send.mutate(ready, {
        onSuccess: ({ recipients }) => {
          toast.success(`${toBanglaDigits(recipients)} জনকে নোটিশ পাঠানো হয়েছে`);
          onClose();
        },
        onError: (error) => {
          setReady(null);
          setFormError(applyApiError(error, ['audience', 'title', 'message'], form.setError));
        },
      });
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 rounded-lg bg-muted p-4">
          <p className="font-semibold break-words">{ready.title}</p>
          <p className="break-words whitespace-pre-line">{ready.message}</p>
        </div>
        <p>
          যাবে: <strong>{ANNOUNCEMENT_AUDIENCE_LABELS[ready.audience]}</strong>। একবার পাঠালে আর
          ফেরানো যাবে না।
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="h-11 px-5" disabled={send.isPending} onClick={submit}>
            {send.isPending ? 'পাঠানো হচ্ছে…' : 'হ্যাঁ, পাঠান'}
          </Button>
          <Button
            variant="outline"
            className="h-11 px-5"
            disabled={send.isPending}
            onClick={() => setReady(null)}
          >
            লেখা বদলান
          </Button>
        </div>
      </div>
    );
  }

  const next = form.handleSubmit((data) => {
    setFormError(null);
    setReady(data);
  });
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void next(event)}>
      <Controller
        control={form.control}
        name="audience"
        render={({ field }) => (
          <div className="flex flex-col gap-1.5">
            <p id="notice-audience" className="text-sm font-medium">
              কাদের পাঠাবেন
            </p>
            <div role="group" aria-labelledby="notice-audience" className="flex flex-wrap gap-2">
              {ANNOUNCEMENT_AUDIENCES.map((value) => (
                <Chip
                  key={value}
                  selected={field.value === value}
                  onClick={() => field.onChange(value)}
                >
                  {ANNOUNCEMENT_AUDIENCE_LABELS[value]}
                </Chip>
              ))}
            </div>
          </div>
        )}
      />
      <FormField id="notice-title" label="শিরোনাম" error={errors.title?.message}>
        <Input
          id="notice-title"
          autoComplete="off"
          className="h-11"
          maxLength={80}
          placeholder="যেমন: শুক্রবার অফিস বন্ধ"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={describedBy('notice-title', errors.title?.message)}
          {...form.register('title')}
        />
      </FormField>
      <FormField id="notice-message" label="কী জানাতে চান" error={errors.message?.message}>
        <Textarea
          id="notice-message"
          rows={4}
          maxLength={NOTIFICATION_BODY_MAX_LENGTH}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={describedBy('notice-message', errors.message?.message)}
          {...form.register('message')}
        />
      </FormField>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11 px-5">
          পরের ধাপ
        </Button>
        <Button type="button" variant="outline" className="h-11 px-5" onClick={onClose}>
          বাতিল
        </Button>
      </div>
    </form>
  );
}
