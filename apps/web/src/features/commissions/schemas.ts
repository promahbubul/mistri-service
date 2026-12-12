import {
  createSettlementBodySchema,
  toBanglaDigits,
  type Commission,
  type CreateSettlementData,
  type SettlementMethod,
} from '@mistri/shared';
import { z } from 'zod';

import type { UploadedPhoto } from '@/lib/upload';

const NOTE_MAX_LENGTH = 255;

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
/** Trimmed, with Bangla digits turned into English ones. */
export const toAsciiDigits = (value: string) =>
  value.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));

/** A DUE commission can be paid unless a payment for it is already waiting for the admin. */
export const isPayable = (commission: Commission) =>
  commission.status === 'DUE' && commission.settlementStatus !== 'PENDING';

export const sumAmounts = (commissions: readonly Commission[]) =>
  commissions.reduce((total, commission) => total + commission.amount, 0);

/**
 * The ticked dues that can still be paid. A due that was waived or paid while the form was open is
 * gone from `payable`, so it is neither counted nor sent.
 */
export const chosenCommissions = (payable: readonly Commission[], ids: readonly string[]) =>
  payable.filter((commission) => ids.includes(commission.id));

export interface SettlementFormValues {
  commissionIds: string[];
  method: SettlementMethod | null;
  trxId: string;
  senderAccount: string;
  proof: UploadedPhoto | null;
  note: string;
}

export const emptySettlementForm = (commissionIds: string[]): SettlementFormValues => ({
  commissionIds,
  method: null,
  trxId: '',
  senderAccount: '',
  proof: null,
  note: '',
});

/** Where an api field error belongs on the form. */
export const API_FIELD_TO_FORM: Record<string, keyof SettlementFormValues | undefined> = {
  commissionIds: 'commissionIds',
  method: 'method',
  trxId: 'trxId',
  senderAccount: 'senderAccount',
  proofKey: 'proof',
  note: 'note',
};

/** The request body; the amount is always the sum of the chosen dues, never typed. */
function toBody(values: SettlementFormValues, payable: readonly Commission[]) {
  const chosen = chosenCommissions(payable, values.commissionIds);
  return {
    commissionIds: chosen.map((commission) => commission.id),
    amount: sumAmounts(chosen),
    // Checked with any method first, so the other fields still get their messages.
    method: values.method ?? 'BANK_TRANSFER',
    trxId: values.trxId,
    senderAccount: toAsciiDigits(values.senderAccount),
    proofKey: values.proof?.key,
    note: values.note.trim() || undefined,
  };
}

const FIELDS = ['commissionIds', 'trxId', 'senderAccount'] as const;

/**
 * The pay form. Every rule is the api's own (createSettlementBodySchema): the TrxID, and the
 * sender number for bKash/Nagad/Rocket. Its output is the body to send.
 */
export function settlementFormSchema(payable: readonly Commission[]) {
  return z
    .custom<SettlementFormValues>()
    .superRefine((values, ctx) => {
      if (values.method === null) {
        ctx.addIssue({ code: 'custom', path: ['method'], message: 'কোন মাধ্যমে পাঠিয়েছেন, বাছুন' });
      }
      if (values.note.trim().length > NOTE_MAX_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['note'],
          message: `${toBanglaDigits(NOTE_MAX_LENGTH)} অক্ষরের বেশি লেখা যাবে না`,
        });
      }
      const parsed = createSettlementBodySchema.safeParse(toBody(values, payable));
      if (parsed.success) return;
      const seen = new Set<string>();
      for (const issue of parsed.error.issues) {
        const field = FIELDS.find((name) => name === issue.path[0]);
        // One message per field: the first is the one that matters.
        if (!field || seen.has(field)) continue;
        seen.add(field);
        ctx.addIssue({ code: 'custom', path: [field], message: issue.message });
      }
    })
    .transform((values): CreateSettlementData =>
      createSettlementBodySchema.parse(toBody(values, payable)),
    );
}
