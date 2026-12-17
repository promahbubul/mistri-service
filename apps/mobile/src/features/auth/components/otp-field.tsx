import { OTP_TTL_MINUTES, toBanglaDigits, type SendOtpResponse } from '@/contracts';
import { useEffect, useState } from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';

import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { toAsciiDigits } from '@/lib/search';

/** Decision 0007 (SMS off): no SMS goes out; the user types the default OTP they were given. */
export const OTP_HINT = 'এখন কোনো SMS যাবে না। আপনাকে দেওয়া টেস্টের OTP লিখুন।';
/** Decision 0009 (SMS on). */
export const SMS_OTP_HINT = `SMS-এ পাঠানো ৬ সংখ্যার কোড লিখুন। কোডটা ${toBanglaDigits(OTP_TTL_MINUTES)} মিনিট চলবে।`;

/** The last POST /auth/otp answer and when it came (a new time restarts the wait). */
export type OtpReply = (SendOtpResponse & { at: number }) | null;

/** The 6-digit code; Bangla digits are turned into English ones as they are typed. */
export function OtpField<T extends FieldValues, TOutput>({
  control,
  name,
  phone,
  onSubmit,
  reply,
  onResend,
  resending = false,
}: {
  control: Control<T, unknown, TOutput>;
  name: Path<T>;
  /** The number it is for, as typed. */
  phone: string;
  onSubmit?: () => void;
  reply: OtpReply;
  onResend: () => void;
  resending?: boolean;
}) {
  return (
    <>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <TextField
            label={`${phone} নম্বরের OTP`}
            hint={reply?.sent ? SMS_OTP_HINT : OTP_HINT}
            placeholder="৬ সংখ্যার কোড"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            autoFocus
            returnKeyType="go"
            value={typeof field.value === 'string' ? field.value : ''}
            onChangeText={(text) => field.onChange(toAsciiDigits(text))}
            onBlur={field.onBlur}
            onSubmitEditing={onSubmit}
            error={fieldState.error?.message}
          />
        )}
      />
      {reply?.sent ? (
        <ResendButton
          key={reply.at}
          wait={reply.resendAfterSeconds ?? 0}
          onResend={onResend}
          resending={resending}
        />
      ) : null}
    </>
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
      title={
        left > 0 ? `${toBanglaDigits(left)} সেকেন্ড পর আবার OTP চাইতে পারবেন` : 'আবার OTP পাঠান'
      }
      variant="ghost"
      disabled={left > 0}
      loading={resending}
      onPress={onResend}
    />
  );
}
