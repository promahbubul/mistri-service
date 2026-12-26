import { bdPhoneSchema, OTP_TTL_MINUTES, toBanglaDigits, type SendOtpResponse } from '@/contracts';
import { useEffect, useState } from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Platform, StyleSheet } from 'react-native';

import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { toAsciiDigits } from '@/lib/search';
import { phoneLabel } from '@/lib/support';

/** The number the user typed, as people read it (০১৭১২-৩৪৫৬৭৮); as typed when it is not valid. */
const readablePhone = (typed: string) => {
  const parsed = bdPhoneSchema.safeParse(typed);
  return parsed.success ? phoneLabel(parsed.data) : typed;
};

/** Decision 0009 (SMS on): where the code went and how long it works. */
const smsSent = (phone: string) =>
  `${readablePhone(phone)} নম্বরে SMS-এ ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটা ${toBanglaDigits(OTP_TTL_MINUTES)} মিনিট চলবে।`;
/** Decision 0007 (SMS off): no SMS goes out; the user types the default OTP they were given. */
const smsOff = (phone: string) =>
  `${readablePhone(phone)} নম্বরের জন্য এখন কোনো SMS যাবে না। আপনাকে দেওয়া টেস্টের OTP লিখুন।`;

/** The last POST /auth/otp answer and when it came (a new time restarts the wait). */
export type OtpReply = (SendOtpResponse & { at: number }) | null;

/** "১ মিনিট ৩৫ সেকেন্ড": the wait in words, in Bangla digits. */
export function formatWait(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const parts = [
    minutes > 0 ? `${toBanglaDigits(minutes)} মিনিট` : '',
    rest > 0 ? `${toBanglaDigits(rest)} সেকেন্ড` : '',
  ];
  return parts.filter(Boolean).join(' ');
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
      <Text color="textMuted">{reply?.sent ? smsSent(phone) : smsOff(phone)}</Text>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <TextField
            label="OTP কোড"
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
        <Text variant="caption" color="textMuted" style={styles.center}>
          আজ এই নম্বরে আর নতুন OTP চাওয়া যাবে না। কোড না পেলে সাপোর্টে যোগাযোগ করুন।
        </Text>
      ) : reply?.sent ? (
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
  if (left > 0) {
    return (
      <Text variant="caption" color="textMuted" style={styles.center}>
        কোড পাননি? {formatWait(left)} পরে আবার পাঠাতে পারবেন
      </Text>
    );
  }
  return (
    <Button title="কোড পাননি? আবার পাঠান" variant="ghost" loading={resending} onPress={onResend} />
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
