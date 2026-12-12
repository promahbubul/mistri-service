import {
  canChangeComplaintStatus,
  updateComplaintBodySchema,
  type ComplaintStatus,
  type UpdateComplaintBody,
} from '@mistri/shared';

/** What the admin can move a complaint to. */
export type ComplaintMove = UpdateComplaintBody['status'];
/** The moves that close it, with a decision the raiser reads. */
export type ClosingMove = Exclude<ComplaintMove, 'IN_REVIEW'>;

const MOVES: readonly ComplaintMove[] = ['IN_REVIEW', 'RESOLVED', 'REJECTED'];

/** The buttons for a complaint in `status`, from the shared rules. */
export const complaintMoves = (status: ComplaintStatus) =>
  MOVES.filter((move) => canChangeComplaintStatus(status, move));

export const MOVE_TEXT: Record<ComplaintMove, { button: string; done: string }> = {
  IN_REVIEW: { button: 'দেখা শুরু করুন', done: 'অভিযোগ পর্যালোচনায় নেওয়া হয়েছে' },
  RESOLVED: { button: 'সমাধান হয়েছে', done: 'অভিযোগের নিষ্পত্তি হয়েছে' },
  REJECTED: { button: 'প্রত্যাখ্যান করুন', done: 'অভিযোগ প্রত্যাখ্যান হয়েছে' },
};

export const CLOSING_TEXT: Record<
  ClosingMove,
  { label: string; placeholder: string; confirm: string }
> = {
  RESOLVED: {
    label: 'কী সমাধান হলো, লিখুন',
    placeholder: 'যেমন: মিস্ত্রী আবার গিয়ে কাজ ঠিক করে দিয়েছেন',
    confirm: 'নিষ্পত্তি নিশ্চিত করুন',
  },
  REJECTED: {
    label: 'কেন প্রত্যাখ্যান করছেন, লিখুন',
    placeholder: 'যেমন: দুই পক্ষের সাথে কথা বলে অভিযোগের প্রমাণ মেলেনি',
    confirm: 'প্রত্যাখ্যান নিশ্চিত করুন',
  },
};

/** The decision as the api's body, or why it cannot be sent. */
export function toClosingBody(
  status: ClosingMove,
  resolution: string,
): { body: UpdateComplaintBody } | { error: string } {
  const parsed = updateComplaintBodySchema.safeParse({ status, resolution });
  return parsed.success
    ? { body: parsed.data }
    : { error: parsed.error.issues[0]?.message ?? 'সিদ্ধান্ত লিখুন' };
}
