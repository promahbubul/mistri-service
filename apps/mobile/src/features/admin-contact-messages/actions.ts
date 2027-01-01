import type { ContactMessageStatus } from '@/contracts';

export type ContactMove = { status: ContactMessageStatus; label: string };

/** The next step for a message: NEW → READ → DONE, and DONE can be opened again. */
export const CONTACT_MOVES: Record<ContactMessageStatus, readonly ContactMove[]> = {
  NEW: [
    { status: 'READ', label: 'দেখা হয়েছে' },
    { status: 'DONE', label: 'সমাধান হয়েছে' },
  ],
  READ: [{ status: 'DONE', label: 'সমাধান হয়েছে' }],
  DONE: [{ status: 'READ', label: 'আবার খুলুন' }],
};
