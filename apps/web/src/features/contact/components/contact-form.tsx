'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CONTACT_AREA_MAX_LENGTH,
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_TOPICS,
  CONTACT_TOPIC_LABELS,
} from '@/contracts';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { applyApiError } from '@/features/auth/errors';

import { useSendContactMessage } from '../hooks';
import {
  CONTACT_FORM_FIELDS,
  contactFormSchema,
  EMPTY_CONTACT_FORM,
  type ContactFormOutput,
  type ContactFormValues,
} from '../schemas';

const SELECT_CLASS =
  'h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive';

/** অনলাইন যোগাযোগ ফর্ম: anyone may send one, no login. */
export function ContactForm() {
  const send = useSendContactMessage();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const form = useForm<ContactFormValues, unknown, ContactFormOutput>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: EMPTY_CONTACT_FORM,
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    send.mutate(values, {
      onSuccess: () => {
        form.reset(EMPTY_CONTACT_FORM);
        setSent(true);
      },
      onError: (failure) => {
        setFormError(applyApiError(failure, CONTACT_FORM_FIELDS, form.setError));
      },
    });
  });

  if (sent) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-8 text-center" role="status">
          <CheckCircle2 className="size-10 text-primary" aria-hidden />
          <p className="text-lg font-semibold">আপনার বার্তা আমরা পেয়েছি</p>
          <p className="text-muted-foreground">বিষয়টি পর্যালোচনা করে আপনার নম্বরে যোগাযোগ করা হবে।</p>
          <Button variant="outline" className="h-11 px-5" onClick={() => setSent(false)}>
            আরেকটি বার্তা পাঠান
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="contact-name" label="আপনার নাম" error={errors.name?.message}>
              <Input
                id="contact-name"
                autoComplete="name"
                maxLength={CONTACT_NAME_MAX_LENGTH}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={describedBy('contact-name', errors.name?.message)}
                {...form.register('name')}
              />
            </FormField>
            <FormField id="contact-phone" label="মোবাইল নম্বর" error={errors.phone?.message}>
              <Input
                id="contact-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="01XXXXXXXXX"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy('contact-phone', errors.phone?.message)}
                {...form.register('phone')}
              />
            </FormField>
            <FormField id="contact-area" label="আপনার জেলা / উপজেলা" error={errors.area?.message}>
              <Input
                id="contact-area"
                maxLength={CONTACT_AREA_MAX_LENGTH}
                placeholder="যেমন ফুলবাড়ীয়া, ময়মনসিংহ"
                aria-invalid={Boolean(errors.area)}
                aria-describedby={describedBy('contact-area', errors.area?.message)}
                {...form.register('area')}
              />
            </FormField>
            <FormField id="contact-topic" label="যোগাযোগের বিষয়" error={errors.topic?.message}>
              <select
                id="contact-topic"
                className={SELECT_CLASS}
                aria-invalid={Boolean(errors.topic)}
                aria-describedby={describedBy('contact-topic', errors.topic?.message)}
                {...form.register('topic')}
              >
                <option value="" disabled>
                  বিষয় বাছুন
                </option>
                {CONTACT_TOPICS.map((topic) => (
                  <option key={topic} value={topic}>
                    {CONTACT_TOPIC_LABELS[topic]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField id="contact-message" label="আপনার বার্তা" error={errors.message?.message}>
            <Textarea
              id="contact-message"
              rows={5}
              maxLength={CONTACT_MESSAGE_MAX_LENGTH}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={describedBy('contact-message', errors.message?.message)}
              {...form.register('message')}
            />
          </FormField>
          <FormError message={formError} />
          <Button
            type="submit"
            variant="action"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={send.isPending}
          >
            {send.isPending ? 'পাঠানো হচ্ছে…' : 'বার্তা জমা দিন'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
