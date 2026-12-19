/**
 * Booking state machine (PROJECT_STORY §5, IMPLEMENTATION_PLAN Phase E).
 * Pure data + functions, no I/O: apps/api uses it to allow or refuse an action (409),
 * web and mobile use it to decide which buttons to show.
 *
 * NOT checked here (apps/api must check them in the service, inside the transaction):
 * - ownership: a WORKER acts only on bookings assigned to them, a CUSTOMER only on their own
 * - START needs BEFORE photos; COMPLETE needs finalAmount and AFTER photos (photos only from
 *   the worker; the admin acting for them sends none)
 * - CANCEL, REJECT, UNASSIGN and DISPUTE need a reason
 * - every change writes booking_status_logs (+ audit_logs for admin actions)
 */
import { z } from 'zod';

import { actingRole, type BookingStatus, type Role } from './enums.ts';

export const BOOKING_ACTIONS = [
  'ASSIGN',
  'ACCEPT',
  'REJECT',
  'UNASSIGN',
  'START',
  'COMPLETE',
  'CONFIRM',
  'DISPUTE',
  'RESOLVE',
  'CANCEL',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];
export const bookingActionSchema = z.enum(BOOKING_ACTIONS).meta({ id: 'BookingAction' });

export interface BookingTransition {
  action: BookingAction;
  from: readonly BookingStatus[];
  to: BookingStatus;
  roles: readonly Role[];
}

/** The whole state machine. Anything not listed here is refused. */
export const BOOKING_TRANSITIONS: readonly BookingTransition[] = [
  { action: 'ASSIGN', from: ['PENDING'], to: 'ASSIGNED', roles: ['ADMIN'] },
  // ACCEPT, START and COMPLETE by the admin: for a worker who answers by phone, not in the app.
  { action: 'ACCEPT', from: ['ASSIGNED'], to: 'ACCEPTED', roles: ['WORKER', 'ADMIN'] },
  { action: 'REJECT', from: ['ASSIGNED'], to: 'PENDING', roles: ['WORKER'] },
  // A worker who can no longer come calls the admin; they never cancel silently.
  { action: 'UNASSIGN', from: ['ASSIGNED', 'ACCEPTED'], to: 'PENDING', roles: ['ADMIN'] },
  { action: 'START', from: ['ACCEPTED'], to: 'IN_PROGRESS', roles: ['WORKER', 'ADMIN'] },
  { action: 'COMPLETE', from: ['IN_PROGRESS'], to: 'COMPLETED', roles: ['WORKER', 'ADMIN'] },
  // Admin can confirm after talking to a customer who never opens the app.
  { action: 'CONFIRM', from: ['COMPLETED'], to: 'CONFIRMED', roles: ['CUSTOMER', 'ADMIN'] },
  { action: 'DISPUTE', from: ['COMPLETED'], to: 'DISPUTED', roles: ['CUSTOMER'] },
  { action: 'RESOLVE', from: ['DISPUTED'], to: 'CONFIRMED', roles: ['ADMIN'] },
  {
    action: 'CANCEL',
    from: ['PENDING', 'ASSIGNED', 'ACCEPTED'],
    to: 'CANCELLED',
    roles: ['CUSTOMER', 'ADMIN'],
  },
  // Emergencies, or a dispute settled as "job cancelled".
  { action: 'CANCEL', from: ['IN_PROGRESS', 'DISPUTED'], to: 'CANCELLED', roles: ['ADMIN'] },
];

/** States with no way out. */
export const FINAL_BOOKING_STATUSES: readonly BookingStatus[] = ['CONFIRMED', 'CANCELLED'];

/** The next status if `role` may take `action` on a booking in `from`, otherwise null (→ 409). */
export function canTransition(
  from: BookingStatus,
  action: BookingAction,
  role: Role,
): BookingStatus | null {
  const transition = BOOKING_TRANSITIONS.find(
    (t) => t.action === action && t.from.includes(from) && t.roles.includes(actingRole(role)),
  );
  return transition ? transition.to : null;
}

/** Actions `role` may take on a booking in `status`, in table order (for buttons). */
export function availableActions(status: BookingStatus, role: Role): BookingAction[] {
  const actions = BOOKING_TRANSITIONS.filter(
    (t) => t.from.includes(status) && t.roles.includes(actingRole(role)),
  ).map((t) => t.action);
  return [...new Set(actions)];
}
