import type { MOBILE_WALLET_METHODS } from '@/contracts';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { FormTextField } from '@/components/form/text-field';
import { PhotoField } from '@/features/worker-apply/components/photo-field';

export type Wallet = (typeof MOBILE_WALLET_METHODS)[number];

/** TrxID, sender number and an optional screenshot: what the admin needs to match the money. */
export function WalletFields<T extends FieldValues>({
  control,
  wallet,
  names,
}: {
  control: Control<T>;
  wallet: Wallet;
  names: { trxId: FieldPath<T>; senderAccount: FieldPath<T>; proof: FieldPath<T> };
}) {
  return (
    <>
      <FormTextField
        control={control}
        name={names.trxId}
        label="TrxID"
        placeholder="যেমন: 9A7B6C5D4E"
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <FormTextField
        control={control}
        name={names.senderAccount}
        label="যে নম্বর থেকে পাঠিয়েছেন"
        placeholder={wallet === 'ROCKET' ? 'যেমন: ০১৭১২৩৪৫৬৭৮৯ (১২ সংখ্যা)' : 'যেমন: ০১৭১২৩৪৫৬৭৮'}
        keyboardType="phone-pad"
        autoCorrect={false}
      />
      <Controller
        control={control}
        name={names.proof}
        render={({ field, fieldState }) => (
          <PhotoField
            label="টাকা পাঠানোর স্ক্রিনশট (ইচ্ছা হলে)"
            hint="থাকলে অ্যাডমিন দ্রুত মিলিয়ে নিতে পারবেন।"
            purpose="PAYMENT_PROOF"
            value={field.value}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
    </>
  );
}
