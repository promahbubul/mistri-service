import { zodResolver } from '@hookform/resolvers/zod';
import { SMS_TEST_MAX_PER_HOUR, toBanglaDigits, type SendTestSmsBody } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';

import { useSendTestSms } from '../hooks';
import { testSmsFormSchema, type TestSmsFormValues } from '../schemas';

/** One SMS to a number the admin types, to see the gateway works. */
export function SmsTestCard() {
  const send = useSendTestSms();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TestSmsFormValues, unknown, SendTestSmsBody>({
    resolver: zodResolver(testSmsFormSchema),
    defaultValues: { phone: '' },
    mode: 'onTouched',
  });
  const submit = form.handleSubmit(({ phone }) => {
    setFormError(null);
    send.mutate(phone, {
      onError: (error) => setFormError(applyApiError(error, ['phone'], form.setError)),
    });
  });
  return (
    <Card>
      <Text variant="heading">টেস্ট SMS</Text>
      <FormTextField
        control={form.control}
        name="phone"
        label="মোবাইল নম্বর"
        placeholder="01XXXXXXXXX"
        hint={`এক ঘণ্টায় সর্বোচ্চ ${toBanglaDigits(SMS_TEST_MAX_PER_HOUR)}টি। প্রতিটিতে টাকা কাটে।`}
        keyboardType="phone-pad"
        maxLength={20}
      />
      <FormError message={formError} />
      {send.isSuccess ? (
        <Text color="primary" accessibilityLiveRegion="polite">
          টেস্ট SMS পাঠানো হয়েছে, ফোনে দেখুন।
        </Text>
      ) : null}
      <Button
        title="টেস্ট SMS পাঠান"
        variant="outline"
        fullWidth
        loading={send.isPending}
        onPress={() => void submit()}
      />
    </Card>
  );
}
