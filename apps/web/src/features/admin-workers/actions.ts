import {
  WORKER_ACTIONS_NEEDING_REASON,
  availableWorkerActions,
  type WorkerAction,
  type WorkerStatus,
} from '@mistri/shared';

import { toAsciiDigits } from '@/features/commissions/schemas';

/** REAPPLY belongs to the worker. */
export type AdminWorkerAction = Exclude<WorkerAction, 'REAPPLY'>;

/** POST /admin/workers/:id/<path> */
export const ACTION_PATHS: Record<AdminWorkerAction, string> = {
  APPROVE: 'approve',
  REJECT: 'reject',
  SUSPEND: 'suspend',
  REINSTATE: 'reinstate',
  BLOCK: 'block',
};

export const needsReason = (action: AdminWorkerAction) =>
  WORKER_ACTIONS_NEEDING_REASON.includes(action);

/** The buttons for a worker in `status`, from the shared state machine. */
export const adminActions = (status: WorkerStatus) =>
  availableWorkerActions(status, 'ADMIN').filter(
    (action): action is AdminWorkerAction => action !== 'REAPPLY',
  );

export const ACTION_TEXT: Record<
  AdminWorkerAction,
  { button: string; confirm: string; explain: string; done: string }
> = {
  APPROVE: {
    button: 'অনুমোদন করুন',
    confirm: 'হ্যাঁ, অনুমোদন করুন',
    explain:
      'NID-এর নাম, ছবি আর নম্বর মিলিয়ে দেখেছেন তো? অনুমোদন দিলে মিস্ত্রী আইডি তৈরি হবে, সবাই তাঁকে খুঁজে পাবেন আর তিনি কাজ নিতে পারবেন।',
    done: 'মিস্ত্রী অনুমোদন পেয়েছেন',
  },
  REJECT: {
    button: 'প্রত্যাখ্যান করুন',
    confirm: 'প্রত্যাখ্যান নিশ্চিত করুন',
    explain: 'মিস্ত্রী এই কারণটা দেখবেন আর আবেদন ঠিক করে আবার জমা দিতে পারবেন।',
    done: 'আবেদন প্রত্যাখ্যান হয়েছে',
  },
  SUSPEND: {
    button: 'সাময়িক নিষ্ক্রিয় করুন',
    confirm: 'নিষ্ক্রিয় করা নিশ্চিত করুন',
    explain:
      'তিনি খোঁজায় আসবেন না আর কাজ নিতে পারবেন না। পরে আবার চালু করা যাবে। হাতে চলতি কাজ থাকলে আগে ব্যবস্থা নিন।',
    done: 'মিস্ত্রী সাময়িক নিষ্ক্রিয় হয়েছেন',
  },
  REINSTATE: {
    button: 'আবার চালু করুন',
    confirm: 'হ্যাঁ, চালু করুন',
    explain: 'মিস্ত্রী আবার খোঁজায় আসবেন আর কাজ নিতে পারবেন।',
    done: 'মিস্ত্রী আবার চালু হয়েছেন',
  },
  BLOCK: {
    button: 'ব্লক করুন',
    confirm: 'চিরতরে ব্লক করুন',
    explain:
      'ব্লক আর কখনো ফেরানো যায় না। তিনি আর লগইনও করতে পারবেন না। হাতে চলতি কাজ থাকলে আগে ব্যবস্থা নিন।',
    done: 'মিস্ত্রী ব্লক হয়েছেন',
  },
};

/**
 * What the admin typed, as the api can find it: Bangla digits become English, and a phone number
 * loses its spaces and dashes (they are stored as +8801…). Undefined when nothing was typed.
 */
export function searchText(typed: string): string | undefined {
  const text = toAsciiDigits(typed);
  const isPhone = /^(\+?88)?[\s-]*0[\d\s-]*$/.test(text);
  return (isPhone ? text.replace(/[\s-]/g, '') : text) || undefined;
}
