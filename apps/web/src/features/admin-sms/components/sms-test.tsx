'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SMS_TEST_MAX_PER_HOUR, toBanglaDigits, type SendTestSmsBody } from '@/contracts';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';

import { useSendTestSms } from '../hooks';
import { testSmsFormSchema, type TestSmsFormValues } from '../schemas';

const HINT = `এক ঘণ্টায় সর্বোচ্চ ${toBanglaDigits(SMS_TEST_MAX_PER_HOUR)}টি। প্রতিটিতে টাকা কাটে।`;

/** One SMS to a number the admin types, to see the gateway works. */
export function SmsTestCard() {
  const send = useSendTestSms();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TestSmsFormValues, unknown, SendTestSmsBody>({
    resolver: zodResolver(testSmsFormSchema),
    defaultValues: { phone: '' },
    mode: 'onTouched',
  });
  const error = form.formState.errors.phone?.message;

  const submit = form.handleSubmit(({ phone }) => {
    setFormError(null);
    send.mutate(phone, {
      onSuccess: () => toast.success('টেস্ট SMS পাঠানো হয়েছে, ফোনে দেখুন'),
      onError: (problem) => setFormError(applyApiError(problem, ['phone'], form.setError)),
    });
  });

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <h2 className="text-lg font-semibold">টেস্ট SMS</h2>
          <FormField id="sms-test-phone" label="মোবাইল নম্বর" error={error} hint={HINT}>
            <Input
              id="sms-test-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="01XXXXXXXXX"
              className="h-11 sm:max-w-72"
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy('sms-test-phone', error, HINT)}
              {...form.register('phone')}
            />
          </FormField>
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={send.isPending}
          >
            <Send aria-hidden />
            {send.isPending ? 'পাঠানো হচ্ছে…' : 'টেস্ট SMS পাঠান'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
