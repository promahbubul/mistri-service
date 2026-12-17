'use client';

import { OTP_TTL_MINUTES, toBanglaDigits, type SendOtpResponse } from '@/contracts';
import { useEffect, useState } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Decision 0007 (SMS off): no SMS goes out; the user types the default OTP they were given. */
export const OTP_HINT = 'এখন কোনো SMS যাবে না। আপনাকে দেওয়া টেস্টের OTP লিখুন।';
/** Decision 0009 (SMS on). */
export const SMS_OTP_HINT = `SMS-এ পাঠানো ৬ সংখ্যার কোড লিখুন। কোডটা ${toBanglaDigits(OTP_TTL_MINUTES)} মিনিট চলবে।`;

/** The 6-digit code, in Bangla or English digits, and "আবার পাঠান" once the wait is over. */
export function OtpField({
  phone,
  error,
  field,
  reply,
  onResend,
  resending = false,
}: {
  /** The number it is for, as typed. */
  phone: string;
  error?: string;
  field: UseFormRegisterReturn<'otp'>;
  /** The last POST /auth/otp answer and when it came (a new time restarts the wait). */
  reply: (SendOtpResponse & { at: number }) | null;
  onResend: () => void;
  resending?: boolean;
}) {
  const hint = reply?.sent ? SMS_OTP_HINT : OTP_HINT;
  return (
    <div className="flex flex-col gap-2">
      <FormField id="otp" label={`${phone} নম্বরের OTP`} error={error} hint={hint}>
        <Input
          id="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="৬ সংখ্যার কোড"
          className="h-11 text-lg tracking-widest"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy('otp', error, hint)}
          autoFocus
          {...field}
        />
      </FormField>
      {reply?.sent ? (
        <ResendButton
          key={reply.at}
          wait={reply.resendAfterSeconds ?? 0}
          onResend={onResend}
          resending={resending}
        />
      ) : null}
    </div>
  );
}

function ResendButton({
  wait,
  onResend,
  resending,
}: {
  wait: number;
  onResend: () => void;
  resending: boolean;
}) {
  const [left, setLeft] = useState(wait);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <Button
      type="button"
      variant="ghost"
      className="h-10 w-fit px-2"
      disabled={left > 0 || resending}
      onClick={onResend}
    >
      {resending
        ? 'পাঠানো হচ্ছে…'
        : left > 0
          ? `${toBanglaDigits(left)} সেকেন্ড পর আবার OTP চাইতে পারবেন`
          : 'আবার OTP পাঠান'}
    </Button>
  );
}
