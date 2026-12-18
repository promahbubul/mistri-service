import { OTP_TTL_MINUTES, toBanglaDigits, type SendOtpResponse } from '@/contracts';
import { useEffect, useState } from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Platform } from 'react-native';

import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { toAsciiDigits } from '@/lib/search';

/** Decision 0007 (SMS off): no SMS goes out; the user types the default OTP they were given. */
export const OTP_HINT = 'এখন কোনো SMS যাবে না। আপনাকে দেওয়া টেস্টের OTP লিখুন।';
/** Decision 0009 (SMS on). */
export const SMS_OTP_HINT = `SMS-এ পাঠানো ৬ সংখ্যার কোড লিখুন। কোডটা ${toBanglaDigits(OTP_TTL_MINUTES)} মিনিট চলবে।`;

/** The last POST /auth/otp answer and when it came (a new time restarts the wait). */
export type OtpReply = (SendOtpResponse & { at: number }) | null;

/** "২:০০": minutes and seconds left, in Bangla digits. */
export function formatWait(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return toBanglaDigits(`${minutes}:${rest}`);
}

/** Android offers the code from the SMS above the keyboard; iOS does the same with oneTimeCode. */
const OTP_AUTOCOMPLETE = Platform.OS === 'android' ? 'sms-otp' : 'one-time-code';

/**
 * The 6-digit code; Bangla digits are turned into English ones as they are typed. Six digits
 * (typed or filled in from the SMS) submit by themselves.
 */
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
            autoComplete={OTP_AUTOCOMPLETE}
            textContentType="oneTimeCode"
            maxLength={6}
            autoFocus
            returnKeyType="go"
            value={typeof field.value === 'string' ? field.value : ''}
            onChangeText={(text) => {
              const code = toAsciiDigits(text);
              field.onChange(code);
              // After the change is in the form, so the submit sees the whole code.
              if (/^\d{6}$/.test(code) && onSubmit) setTimeout(onSubmit, 0);
            }}
            onBlur={field.onBlur}
            onSubmitEditing={onSubmit}
            error={fieldState.error?.message}
          />
        )}
      />
      {reply?.sent && reply.sendsLeft === 0 ? (
        <Text variant="caption" color="textMuted">
          আজ এই নম্বরে আর নতুন OTP চাওয়া যাবে না। কোড না পেলে সাপোর্টে যোগাযোগ করুন।
        </Text>
      ) : reply?.sent ? (
        <>
          <ResendButton
            key={reply.at}
            wait={reply.resendAfterSeconds ?? 0}
            onResend={onResend}
            resending={resending}
          />
          {reply.sendsLeft !== undefined ? (
            <Text variant="caption" color="textMuted">
              আজ আর {toBanglaDigits(reply.sendsLeft)} বার নতুন OTP চাওয়া যাবে
            </Text>
          ) : null}
        </>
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
      title={left > 0 ? `${formatWait(left)} পর আবার OTP চাইতে পারবেন` : 'আবার OTP পাঠান'}
      variant="ghost"
      disabled={left > 0}
      loading={resending}
      onPress={onResend}
    />
  );
}
