import {
  createSettlementBodySchema,
  toBanglaDigits,
  type Commission,
  type CreateSettlementData,
  type SettlementMethod,
} from '@mistri/shared';
import { z } from 'zod';

const NOTE_MAX_LENGTH = 255;

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const toAsciiDigits = (value: string) =>
  value.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));

/** A DUE commission can be paid unless a payment for it is already waiting for the admin. */
export const isPayable = (commission: Commission) =>
  commission.status === 'DUE' && commission.settlementStatus !== 'PENDING';

export const sumAmounts = (commissions: readonly Commission[]) =>
  commissions.reduce((total, commission) => total + commission.amount, 0);

export interface SettlementFormValues {
  commissionIds: string[];
  method: SettlementMethod | null;
  trxId: string;
  senderAccount: string;
  proof: { key: string; uri: string } | null;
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

/** The request body; the amount is always the sum of the chosen dues, never typed. */
function toBody(values: SettlementFormValues, due: readonly Commission[]) {
  const chosen = due.filter((commission) => values.commissionIds.includes(commission.id));
  return {
    commissionIds: values.commissionIds,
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
export function settlementFormSchema(due: readonly Commission[]) {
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
      const parsed = createSettlementBodySchema.safeParse(toBody(values, due));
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
      createSettlementBodySchema.parse(toBody(values, due)),
    );
}
