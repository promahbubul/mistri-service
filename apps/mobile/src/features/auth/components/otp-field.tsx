import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';

import { TextField } from '@/components/form/text-field';
import { toAsciiDigits } from '@/lib/search';

/** Decision 0007: no SMS goes out yet; the user types the default OTP they were given. */
export const OTP_HINT = 'এখন কোনো SMS যাবে না। আপনাকে দেওয়া টেস্টের OTP লিখুন।';

/** The 6-digit code; Bangla digits are turned into English ones as they are typed. */
export function OtpField<T extends FieldValues, TOutput>({
  control,
  name,
  phone,
  onSubmit,
}: {
  control: Control<T, unknown, TOutput>;
  name: Path<T>;
  /** The number it is for, as typed. */
  phone: string;
  onSubmit?: () => void;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          label={`${phone} নম্বরের OTP`}
          hint={OTP_HINT}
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
  );
}
