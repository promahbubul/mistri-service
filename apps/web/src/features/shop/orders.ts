import {
  formatTaka,
  isMobileWallet,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  resubmitOrderPaymentBodySchema,
  toBanglaDigits,
  type MOBILE_WALLET_METHODS,
  type Order,
  type ResubmitOrderPaymentBody,
} from '@mistri/shared';
import { z } from 'zod';

import { toAsciiDigits } from '@/features/commissions/schemas';
import type { UploadedPhoto } from '@/lib/upload';

const NAMES_SHOWN = 2;

/** "ইলেকট্রিক তার × ২০, সুইচ × ৪ আর ১ রকম পণ্য" */
export function itemsText(items: Order['items']): string {
  const names = items
    .slice(0, NAMES_SHOWN)
    .map((item) => `${item.nameBn} × ${toBanglaDigits(item.quantity)}`)
    .join(', ');
  const more = items.length - NAMES_SHOWN;
  return more > 0 ? `${names} আর ${toBanglaDigits(more)} রকম পণ্য` : names;
}

/** "বিকাশ · পরিশোধিত". Unpaid cash has no status: nothing is waiting to be checked. */
export function paymentText({
  paymentMethod,
  paymentStatus,
}: Pick<Order, 'paymentMethod' | 'paymentStatus'>): string {
  const method = PAYMENT_METHOD_LABELS[paymentMethod];
  if (paymentMethod === 'CASH' && paymentStatus === 'PENDING') return method;
  return `${method} · ${PAYMENT_STATUS_LABELS[paymentStatus]}`;
}

/** What happens next, in words. null when the page says it elsewhere (a rejected TrxID). */
export function orderHint(
  order: Pick<Order, 'status' | 'deliveryMethod' | 'paymentMethod' | 'paymentStatus' | 'total'>,
): string | null {
  const home = order.deliveryMethod === 'HOME_DELIVERY';
  const cash =
    order.paymentMethod === 'CASH' ? ` নেওয়ার সময় ${formatTaka(order.total)} নগদ দেবেন।` : '';
  switch (order.status) {
    case 'PLACED':
      if (order.paymentStatus === 'FAILED') return null;
      if (order.paymentMethod === 'CASH') return 'অ্যাডমিন দেখে অর্ডার নিশ্চিত করবেন।';
      return order.paymentStatus === 'PAID'
        ? 'আপনার টাকা পাওয়া গেছে। অ্যাডমিন এখন অর্ডার নিশ্চিত করবেন।'
        : 'অ্যাডমিন আপনার পাঠানো টাকা মিলিয়ে দেখছেন। মিললে অর্ডার নিশ্চিত করবেন।';
    case 'CONFIRMED':
      return home
        ? 'অর্ডার নিশ্চিত হয়েছে, জিনিস পাঠানোর ব্যবস্থা হচ্ছে।'
        : 'অর্ডার নিশ্চিত হয়েছে, জিনিস গোছানো হচ্ছে। তৈরি হলে দোকান থেকে নিয়ে যাবেন।';
    case 'READY_FOR_PICKUP':
      return `আপনার জিনিস তৈরি, দোকান থেকে নিয়ে যান।${cash}`;
    case 'OUT_FOR_DELIVERY':
      return `আপনার জিনিস পাঠানো হয়েছে, পথে আছে।${cash}`;
    case 'DELIVERED':
      return 'জিনিস বুঝে পেয়েছেন। মিস্ত্রী ২৪/৭ শপ ব্যবহারের জন্য ধন্যবাদ।';
    case 'CANCELLED':
      return 'অর্ডারটা বাতিল হয়েছে।';
  }
}

/** A cancelled order the buyer may have sent money for: the admin returns it by hand (0006). */
export const mayNeedRefund = (order: Pick<Order, 'status' | 'paymentMethod'>) =>
  order.status === 'CANCELLED' && isMobileWallet(order.paymentMethod);

// ── A new TrxID ─────────────────────────────────────────────────────────

export interface ResubmitValues {
  paymentMethod: (typeof MOBILE_WALLET_METHODS)[number];
  trxId: string;
  senderAccount: string;
  proof: UploadedPhoto | null;
}

/** Where an api field error belongs on the form. */
export const RESUBMIT_FIELDS: Record<string, keyof ResubmitValues | undefined> = {
  paymentMethod: 'paymentMethod',
  trxId: 'trxId',
  senderAccount: 'senderAccount',
  proofKey: 'proof',
};

export const toResubmitBody = (values: ResubmitValues): ResubmitOrderPaymentBody => ({
  paymentMethod: values.paymentMethod,
  trxId: values.trxId,
  senderAccount: toAsciiDigits(values.senderAccount),
  proofKey: values.proof?.key,
});

/**
 * Every rule is the api's own (resubmitOrderPaymentBodySchema). It looks at the sender's number
 * only once the TrxID is right, so the number is also checked with a good TrxID: the buyer sees
 * both problems at once.
 */
export const resubmitSchema = z.custom<ResubmitValues>().superRefine((values, ctx) => {
  const seen = new Set<string>();
  for (const part of [values, { ...values, trxId: 'AAAA0000' }]) {
    const parsed = resubmitOrderPaymentBodySchema.safeParse(toResubmitBody(part));
    for (const issue of parsed.error?.issues ?? []) {
      const field = RESUBMIT_FIELDS[String(issue.path[0])];
      if (!field || seen.has(field)) continue;
      seen.add(field);
      ctx.addIssue({ code: 'custom', path: [field], message: issue.message });
    }
  }
});
