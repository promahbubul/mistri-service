import {
  MOBILE_WALLET_METHODS,
  formatPhoneLocal,
  paymentAccountsSchema,
  toBanglaDigits,
  type PaymentAccounts,
  type SettlementMethod,
} from '@mistri/shared';

import { toAsciiDigits } from '@/features/commissions/schemas';

export const WALLET_FIELDS = ['number', 'type'] as const;
export const BANK_FIELDS = [
  'bankName',
  'branch',
  'accountName',
  'accountNumber',
  'routingNumber',
] as const;
export type AccountField = (typeof WALLET_FIELDS)[number] | (typeof BANK_FIELDS)[number];
/** What is typed for one method. A field that was not touched yet is missing. */
export type AccountValues = Partial<Record<AccountField, string>>;

const TEXT_MAX_LENGTH = 100;

export const accountFields = (method: SettlementMethod): readonly AccountField[] =>
  (MOBILE_WALLET_METHODS as readonly SettlementMethod[]).includes(method)
    ? WALLET_FIELDS
    : BANK_FIELDS;

/** The saved account as form values; empty when the method has none. */
export function toAccountValues(
  method: SettlementMethod,
  accounts: PaymentAccounts,
): AccountValues {
  if (method === 'BANK_TRANSFER') return { ...accounts.BANK_TRANSFER };
  const wallet = accounts[method];
  return wallet ? { number: formatPhoneLocal(wallet.number), type: wallet.type } : {};
}

/** Account numbers are often written in groups: "1234-5678 90", and in Bangla digits. */
const digits = (value: string) => toAsciiDigits(value).replace(/[\s-]/g, '');

function clean(field: AccountField, value: string): string {
  const numeric = field === 'number' || field === 'accountNumber' || field === 'routingNumber';
  return numeric ? digits(value) : value.trim();
}

function errorMessage(field: AccountField, value: string, apiMessage: string): string {
  if (field === 'type') return 'অ্যাকাউন্টের ধরন বাছুন';
  if (value === '') return 'এই ঘরটা খালি রাখা যাবে না';
  if (value.length > TEXT_MAX_LENGTH) {
    return `${toBanglaDigits(TEXT_MAX_LENGTH)} অক্ষরের বেশি লেখা যাবে না`;
  }
  return apiMessage;
}

export type ParsedAccount =
  /** `accounts` holds only this method. */
  | { ok: true; accounts: PaymentAccounts }
  | { ok: false; errors: Partial<Record<AccountField, string>> };

/** Checks one method's form with the api's own rules. */
export function parseAccount(method: SettlementMethod, values: AccountValues): ParsedAccount {
  const fields = accountFields(method);
  const cleaned: AccountValues = {};
  for (const field of fields) cleaned[field] = clean(field, values[field] ?? '');
  const parsed = paymentAccountsSchema.safeParse({
    // Only the routing number may be left out.
    [method]: { ...cleaned, routingNumber: cleaned.routingNumber || undefined },
  });
  if (parsed.success) return { ok: true, accounts: parsed.data };

  const errors: Partial<Record<AccountField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = fields.find((name) => name === issue.path[1]);
    // One message per field: the first is the one that matters.
    if (field) errors[field] ??= errorMessage(field, cleaned[field] ?? '', issue.message);
  }
  return { ok: false, errors };
}

/** Changes one method and leaves the others as they are; `undefined` turns the method off. */
export function withAccount(
  all: PaymentAccounts,
  method: SettlementMethod,
  change: PaymentAccounts | undefined,
): PaymentAccounts {
  const next = { ...all };
  delete next[method];
  return { ...next, ...change };
}
