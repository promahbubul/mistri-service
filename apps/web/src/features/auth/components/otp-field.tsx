import type { UseFormRegisterReturn } from 'react-hook-form';

import { describedBy, FormField } from '@/components/form/form-field';
import { Input } from '@/components/ui/input';

/** Decision 0007: no SMS goes out yet; the user types the default OTP they were given. */
export const OTP_HINT = 'এখন কোনো SMS যাবে না। আপনাকে দেওয়া টেস্টের OTP লিখুন।';

/** The 6-digit code, in Bangla or English digits. */
export function OtpField({
  phone,
  error,
  field,
}: {
  /** The number it is for, as typed. */
  phone: string;
  error?: string;
  field: UseFormRegisterReturn<'otp'>;
}) {
  return (
    <FormField id="otp" label={`${phone} নম্বরের OTP`} error={error} hint={OTP_HINT}>
      <Input
        id="otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="৬ সংখ্যার কোড"
        className="h-11 text-lg tracking-widest"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy('otp', error, OTP_HINT)}
        autoFocus
        {...field}
      />
    </FormField>
  );
}
