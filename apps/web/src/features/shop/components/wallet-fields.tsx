import type { MOBILE_WALLET_METHODS } from '@mistri/shared';
import type { UseFormRegisterReturn } from 'react-hook-form';

import { describedBy, FormField } from '@/components/form/form-field';
import { Input } from '@/components/ui/input';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import type { UploadedPhoto } from '@/lib/upload';

export type Wallet = (typeof MOBILE_WALLET_METHODS)[number];

/** TrxID, sender number and an optional screenshot: what the admin needs to match the money. */
export function WalletFields({
  wallet,
  trxId,
  senderAccount,
  proof,
  errors,
}: {
  wallet: Wallet;
  trxId: UseFormRegisterReturn;
  senderAccount: UseFormRegisterReturn;
  proof: { value: UploadedPhoto | null; onChange: (photo: UploadedPhoto | null) => void };
  errors: { trxId?: string; senderAccount?: string; proof?: string };
}) {
  return (
    <>
      <FormField id="trxId" label="TrxID" error={errors.trxId}>
        <Input
          id="trxId"
          placeholder="যেমন: 9A7B6C5D4E"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="h-11"
          aria-invalid={Boolean(errors.trxId)}
          aria-describedby={describedBy('trxId', errors.trxId)}
          {...trxId}
        />
      </FormField>
      <FormField id="senderAccount" label="যে নম্বর থেকে পাঠিয়েছেন" error={errors.senderAccount}>
        <Input
          id="senderAccount"
          inputMode="tel"
          placeholder={wallet === 'ROCKET' ? 'যেমন: ০১৭১২৩৪৫৬৭৮৯ (১২ সংখ্যা)' : 'যেমন: ০১৭১২৩৪৫৬৭৮'}
          autoComplete="off"
          className="h-11"
          aria-invalid={Boolean(errors.senderAccount)}
          aria-describedby={describedBy('senderAccount', errors.senderAccount)}
          {...senderAccount}
        />
      </FormField>
      <PhotoField
        label="টাকা পাঠানোর স্ক্রিনশট (ইচ্ছা হলে)"
        hint="থাকলে অ্যাডমিন দ্রুত মিলিয়ে নিতে পারবেন।"
        purpose="PAYMENT_PROOF"
        value={proof.value}
        onChange={proof.onChange}
        error={errors.proof}
      />
    </>
  );
}
