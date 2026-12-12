import {
  cancelOrderBodySchema,
  canReviewOrderPayment,
  formatTaka,
  isMobileWallet,
  ORDER_STOCK_TAKEN_STATUSES,
  orderNoteBodySchema,
  type AdminOrder,
  type CancelOrderBody,
  type OrderAction,
  type OrderNoteBody,
} from '@mistri/shared';

import { toAsciiDigits } from '@/features/commissions/schemas';

export type OrderActionRequest =
  | { action: Exclude<OrderAction, 'CANCEL'>; body: OrderNoteBody }
  | { action: 'CANCEL'; body: CancelOrderBody };

type OrderState = Pick<
  AdminOrder,
  'status' | 'deliveryMethod' | 'paymentMethod' | 'paymentStatus' | 'total'
>;

interface ActionText {
  /** The button that opens the question. */
  button: string;
  question: string;
  confirm: string;
  done: string;
}

/** Every action asks once more: none of them can be taken back. */
export function actionText(action: OrderAction, order: OrderState): ActionText {
  switch (action) {
    case 'CONFIRM':
      return {
        button: 'অর্ডার নিশ্চিত করুন',
        question: 'সব জিনিস দোকানে আছে তো? নিশ্চিত করলে স্টক থেকে কমে যাবে, ক্রেতাও জানতে পারবেন।',
        confirm: 'হ্যাঁ, নিশ্চিত করুন',
        done: 'অর্ডার নিশ্চিত হয়েছে',
      };
    case 'MARK_READY':
      return {
        button: 'নেওয়ার জন্য প্রস্তুত',
        question: 'জিনিস গোছানো শেষ? ক্রেতাকে জানানো হবে যে দোকান থেকে নিয়ে যেতে পারবেন।',
        confirm: 'হ্যাঁ, প্রস্তুত',
        done: 'ক্রেতাকে আসতে বলা হয়েছে',
      };
    case 'DISPATCH':
      return {
        button: 'ডেলিভারিতে পাঠান',
        question: 'জিনিস নিয়ে কেউ রওনা হয়েছেন? ক্রেতাকে জানানো হবে যে জিনিস পথে আছে।',
        confirm: 'হ্যাঁ, পাঠানো হয়েছে',
        done: 'ডেলিভারিতে পাঠানো হয়েছে',
      };
    case 'DELIVER':
      return {
        button: 'পৌঁছে গেছে',
        question:
          order.paymentMethod === 'CASH'
            ? `ক্রেতা জিনিস পেয়েছেন, আর নগদ ${formatTaka(order.total)} বুঝে নেওয়া হয়েছে? এরপর আর বদলানো যাবে না।`
            : 'ক্রেতা জিনিস হাতে পেয়েছেন? এরপর আর বদলানো যাবে না।',
        confirm: 'হ্যাঁ, পৌঁছে গেছে',
        done: 'অর্ডার শেষ হয়েছে',
      };
    case 'CANCEL':
      return {
        button: 'অর্ডার বাতিল করুন',
        question: [
          'বাতিল করলে আর ফেরানো যাবে না।',
          ORDER_STOCK_TAKEN_STATUSES.includes(order.status) ? 'জিনিসগুলো আবার স্টকে যোগ হবে।' : '',
          refundText(order),
        ]
          .filter(Boolean)
          .join(' '),
        confirm: 'হ্যাঁ, বাতিল করুন',
        done: 'অর্ডার বাতিল হয়েছে',
      };
  }
}

/** Money is given back by hand (0006), so the admin has to be told. */
function refundText({ paymentMethod, paymentStatus, total }: OrderState): string {
  if (paymentStatus === 'PAID') return `ক্রেতার ${formatTaka(total)} আপনাকে হাতে ফেরত দিতে হবে।`;
  if (isMobileWallet(paymentMethod) && paymentStatus === 'PENDING') {
    return `টাকা এখনো যাচাই হয়নি। ${formatTaka(total)} এসে থাকলে হাতে ফেরত দিতে হবে।`;
  }
  return '';
}

/** What the order waits for, on top of its page. */
export function adminOrderHint(order: OrderState): string {
  switch (order.status) {
    case 'PLACED':
      if (canReviewOrderPayment(order)) {
        return 'আগে নিচের TrxID মিলিয়ে টাকা যাচাই করুন। টাকা মিললে অর্ডার নিশ্চিত করতে পারবেন।';
      }
      if (order.paymentStatus === 'FAILED') {
        return 'টাকা মেলেনি, ক্রেতাকে জানানো হয়েছে। নতুন TrxID দিলে আবার যাচাই করতে পারবেন।';
      }
      return 'জিনিসগুলো আছে কি না দেখে অর্ডার নিশ্চিত করুন।';
    case 'CONFIRMED':
      return order.deliveryMethod === 'PICKUP'
        ? 'জিনিস গুছিয়ে রাখুন, তারপর ক্রেতাকে আসতে বলুন।'
        : 'জিনিস গুছিয়ে ক্রেতার ঠিকানায় পাঠান।';
    case 'READY_FOR_PICKUP':
      return 'ক্রেতা দোকানে এসে নিয়ে যাবেন।';
    case 'OUT_FOR_DELIVERY':
      return 'জিনিস পথে আছে।';
    case 'DELIVERED':
      return 'ক্রেতা জিনিস পেয়েছেন, অর্ডার শেষ।';
    case 'CANCELLED':
      return order.paymentStatus === 'REFUNDED'
        ? `অর্ডার বাতিল। ক্রেতার ${formatTaka(order.total)} হাতে ফেরত দেওয়া না হয়ে থাকলে দিয়ে দিন।`
        : 'অর্ডার বাতিল হয়েছে।';
  }
}

/** The note (or the reason, for CANCEL) as the api wants it, or what is wrong with it. */
export function toActionRequest(
  action: OrderAction,
  text: string,
): { ok: true; request: OrderActionRequest } | { ok: false; error: string | undefined } {
  if (action === 'CANCEL') {
    const parsed = cancelOrderBodySchema.safeParse({ reason: text });
    return parsed.success
      ? { ok: true, request: { action, body: parsed.data } }
      : { ok: false, error: parsed.error.issues[0]?.message };
  }
  const parsed = orderNoteBodySchema.safeParse({ note: text.trim() || undefined });
  return parsed.success
    ? { ok: true, request: { action, body: parsed.data } }
    : { ok: false, error: parsed.error.issues[0]?.message };
}

/** The api knows order numbers and TrxIDs only in English digits, without spaces. */
export const searchText = (typed: string): string | undefined =>
  toAsciiDigits(typed).replace(/\s/g, '').toUpperCase() || undefined;
