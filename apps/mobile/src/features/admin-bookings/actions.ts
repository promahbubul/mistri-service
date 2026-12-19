import {
  ON_BEHALF_ACTIONS,
  adminCompleteBookingBodySchema,
  bookingReasonBodySchema,
  dhakaDayRangeToUtc,
  resolveBookingBodySchema,
  type AdminCompleteBookingBody,
  type BookingAction,
  type BookingActionBody,
  type BookingStatus,
  type CUSTOMER_PAYMENT_METHODS,
  type OnBehalfAction,
} from '@/contracts';

import { completeFormSchema } from '@/features/bookings/schemas';

export type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];

/** The admin's moves that take a short form. ASSIGN has its own list of workers to pick from. */
const FORM_ACTIONS = [
  'CONFIRM',
  'RESOLVE',
  'ACCEPT',
  'START',
  'COMPLETE',
  'UNASSIGN',
  'CANCEL',
] as const;
export type AdminFormAction = (typeof FORM_ACTIONS)[number];

/** The buttons, from the `actions` the api sent: what moves the job forward first. */
export const adminFormActions = (actions: readonly BookingAction[]): AdminFormAction[] =>
  FORM_ACTIONS.filter((action) => actions.includes(action));

export const needsPayment = (action: AdminFormAction) =>
  action === 'CONFIRM' || action === 'RESOLVE';
/** A step the admin takes for a worker who answers by phone. */
export const isOnBehalf = (action: AdminFormAction): action is OnBehalfAction =>
  (ON_BEHALF_ACTIONS as readonly string[]).includes(action);
/** Moves the job forward; the others take something away. */
export const isForward = (action: AdminFormAction) => needsPayment(action) || isOnBehalf(action);
export const needsText = (action: AdminFormAction) =>
  action === 'COMPLETE' || (action !== 'CONFIRM' && !isOnBehalf(action));

/** What the status asks of the admin. */
export const STATUS_HINTS: Record<BookingStatus, string> = {
  PENDING: 'এখনো কোনো মিস্ত্রী দেওয়া হয়নি। "মিস্ত্রী দিন" চেপে একজনকে কাজটা দিন।',
  ASSIGNED:
    'মিস্ত্রীকে কাজটা দেওয়া হয়েছে, তিনি এখনো গ্রহণ করেননি। দেরি হলে ফোন করুন; রাজি থাকলে তাঁর হয়ে গ্রহণ করতে পারেন।',
  ACCEPTED: 'মিস্ত্রী কাজটা নিয়েছেন, ঠিক করা সময়ে যাবেন।',
  IN_PROGRESS: 'মিস্ত্রী কাজ করছেন।',
  COMPLETED: 'মিস্ত্রী কাজ শেষ করেছেন। গ্রাহকের নিশ্চিত করা বাকি।',
  CONFIRMED: 'কাজ শেষ, এই বুকিংয়ে আর কিছু করার নেই।',
  DISPUTED: 'গ্রাহক অভিযোগ করেছেন। দুই পক্ষের সাথে ফোনে কথা বলে সিদ্ধান্ত নিন।',
  CANCELLED: 'বুকিংটা বাতিল হয়েছে।',
};

interface ActionText {
  button: string;
  confirm: string;
  explain: string;
  label: string;
  done: string;
}

const ACTION_TEXT: Record<AdminFormAction, ActionText> = {
  CONFIRM: {
    button: 'গ্রাহকের হয়ে নিশ্চিত করুন',
    confirm: 'হ্যাঁ, নিশ্চিত করুন',
    explain:
      'গ্রাহক অ্যাপ ব্যবহার করতে না পারলে তাঁকে ফোন করে জেনে নিন: কাজ ঠিক হয়েছে আর বিলের টাকা দিয়েছেন। নিশ্চিত করলে মিস্ত্রীর কমিশন হিসাব হবে, আর ফেরানো যাবে না।',
    label: '',
    done: 'কাজ নিশ্চিত হয়েছে',
  },
  RESOLVE: {
    button: 'বিল ঠিক আছে, নিষ্পত্তি করুন',
    confirm: 'নিষ্পত্তি নিশ্চিত করুন',
    explain:
      'মিস্ত্রীর কাজ আর বিল ঠিক থাকলে এটা বাছুন। পুরো বিল ধরে মিস্ত্রীর কমিশন হিসাব হবে, আর ফেরানো যাবে না।',
    label: 'কীভাবে মীমাংসা হলো, লিখুন',
    done: 'অভিযোগের নিষ্পত্তি হয়েছে',
  },
  ACCEPT: {
    button: 'মিস্ত্রীর হয়ে গ্রহণ করুন',
    confirm: 'হ্যাঁ, গ্রহণ করুন',
    explain: 'মিস্ত্রীকে ফোন করে জেনে নিন তিনি ঠিক সময়ে যেতে পারবেন। গ্রাহক তাঁর ফোন নম্বর দেখতে পাবেন।',
    label: '',
    done: 'মিস্ত্রীর হয়ে কাজ গ্রহণ হয়েছে',
  },
  START: {
    button: 'কাজ শুরু দেখান',
    confirm: 'হ্যাঁ, শুরু হয়েছে',
    explain: 'মিস্ত্রী কাজ শুরু করে অ্যাপে জানাতে না পারলে এটা বাছুন। কাজের আগের ছবি লাগবে না।',
    label: '',
    done: 'কাজ শুরু হয়েছে',
  },
  COMPLETE: {
    button: 'কাজ শেষ দেখান',
    confirm: 'হ্যাঁ, কাজ শেষ',
    explain: 'মিস্ত্রী আর গ্রাহকের সাথে কথা বলে মোট বিল লিখুন। এরপর গ্রাহক কাজটা নিশ্চিত করবেন।',
    label: 'কী কাজ হয়েছে (না লিখলেও চলবে)',
    done: 'কাজ শেষ হয়েছে',
  },
  UNASSIGN: {
    button: 'মিস্ত্রী সরিয়ে নিন',
    confirm: 'সরিয়ে নেওয়া নিশ্চিত করুন',
    explain: 'বুকিংটা আবার অপেক্ষমাণ হবে, তখন আরেকজনকে দিতে পারবেন। মিস্ত্রীকে আগে ফোনে জানান।',
    label: 'কেন সরিয়ে নিচ্ছেন, লিখুন',
    done: 'মিস্ত্রীকে সরিয়ে নেওয়া হয়েছে',
  },
  CANCEL: {
    button: 'বুকিং বাতিল করুন',
    confirm: 'বাতিল নিশ্চিত করুন',
    explain: 'বাতিল করলে আর ফেরানো যায় না, গ্রাহককে নতুন করে বুক করতে হবে।',
    label: 'কেন বাতিল করছেন, লিখুন',
    done: 'বুকিং বাতিল হয়েছে',
  },
};

/** Cancelling means something else once the customer has complained about finished work. */
export function actionText(action: AdminFormAction, status: BookingStatus): ActionText {
  const text = ACTION_TEXT[action];
  if (action !== 'CANCEL' || status !== 'DISPUTED') return text;
  return {
    ...text,
    button: 'গ্রাহকের পক্ষে বাতিল করুন',
    explain:
      'গ্রাহকের অভিযোগ ঠিক হলে এটা বাছুন। কাজটা বাতিল হবে, মিস্ত্রীর কোনো কমিশন হবে না, আর ফেরানো যাবে না।',
  };
}

export type AdminFormBody =
  | BookingActionBody<Exclude<AdminFormAction, OnBehalfAction>>
  | BookingActionBody<'ACCEPT'>
  | AdminCompleteBookingBody;
export interface AdminFormErrors {
  amount?: string;
  text?: string;
  method?: string;
}

/** The typed form as the api's body, or what is missing from it. */
export function toActionBody(
  action: AdminFormAction,
  {
    text,
    method,
    amount = '',
  }: { text: string; method: CustomerPaymentMethod | null; amount?: string },
): { body: AdminFormBody } | { errors: AdminFormErrors } {
  if (action === 'COMPLETE') {
    const bill = completeFormSchema.shape.amount.safeParse(amount);
    const note = adminCompleteBookingBodySchema.shape.note.safeParse(text);
    if (bill.success && note.success) {
      return { body: { finalAmount: bill.data, ...(note.data ? { note: note.data } : {}) } };
    }
    return {
      errors: {
        amount: bill.error?.issues[0]?.message,
        text: note.error?.issues[0]?.message,
      },
    };
  }
  if (isOnBehalf(action)) return { body: {} };
  const errors: AdminFormErrors = {};
  if (needsPayment(action) && !method) errors.method = 'গ্রাহক কীভাবে টাকা দিয়েছেন, বাছুন';
  if (needsText(action)) {
    const schema =
      action === 'RESOLVE'
        ? resolveBookingBodySchema.shape.note
        : bookingReasonBodySchema.shape.reason;
    const parsed = schema.safeParse(text);
    if (!parsed.success) errors.text = parsed.error.issues[0]?.message;
  }
  if (errors.text || errors.method) return { errors };
  if (action === 'CONFIRM' && method) return { body: { paymentMethod: method } };
  if (action === 'RESOLVE' && method) return { body: { note: text.trim(), paymentMethod: method } };
  return { body: { reason: text.trim() } };
}

/** One day in Dhaka ("2026-12-12") as the api's from/to; nothing when no day is picked. */
export function dayRange(day: string): { from?: string; to?: string } {
  if (!day) return {};
  const { start, end } = dhakaDayRangeToUtc(day, day);
  return { from: start.toISOString(), to: end.toISOString() };
}
