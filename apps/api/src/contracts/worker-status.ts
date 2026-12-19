/**
 * Worker account state machine (PROJECT_STORY §5, IMPLEMENTATION_PLAN Phase D).
 * Pure data + functions, no I/O: apps/api refuses anything not listed (409),
 * the admin panel uses it to decide which buttons to show.
 *
 * NOT checked here (apps/api must do it in the service, inside one transaction):
 * - APPROVE sets worker_code (M247-NNN from `counters`), approved_at, approved_by_id
 * - SUSPEND and BLOCK set availability to OFFLINE; BLOCK also blocks the user account
 *   and UNBLOCK opens it again
 * - every admin action writes audit_logs (old and new status, reason)
 */
import { z } from 'zod';

import { actingRole, type Role, type WorkerStatus } from './enums.ts';

export const WORKER_ACTIONS = [
  'APPROVE',
  'REJECT',
  'REAPPLY',
  'SUSPEND',
  'REINSTATE',
  'BLOCK',
  'UNBLOCK',
] as const;
export type WorkerAction = (typeof WORKER_ACTIONS)[number];
export const workerActionSchema = z.enum(WORKER_ACTIONS).meta({ id: 'WorkerAction' });

export interface WorkerTransition {
  action: WorkerAction;
  from: readonly WorkerStatus[];
  to: WorkerStatus;
  roles: readonly Role[];
}

/** The whole state machine. Anything not listed here is refused. */
export const WORKER_TRANSITIONS: readonly WorkerTransition[] = [
  { action: 'APPROVE', from: ['PENDING_VERIFICATION'], to: 'APPROVED', roles: ['ADMIN'] },
  { action: 'REJECT', from: ['PENDING_VERIFICATION'], to: 'REJECTED', roles: ['ADMIN'] },
  // A rejected worker fixes the application (POST /workers/apply) and waits for review again.
  { action: 'REAPPLY', from: ['REJECTED'], to: 'PENDING_VERIFICATION', roles: ['WORKER'] },
  // e.g. unpaid commission over the limit (decision 0004) or a complaint under review.
  { action: 'SUSPEND', from: ['APPROVED'], to: 'SUSPENDED', roles: ['ADMIN'] },
  { action: 'REINSTATE', from: ['SUSPENDED'], to: 'APPROVED', roles: ['ADMIN'] },
  {
    action: 'BLOCK',
    from: ['PENDING_VERIFICATION', 'APPROVED', 'REJECTED', 'SUSPENDED'],
    to: 'BLOCKED',
    roles: ['ADMIN'],
  },
  // A block made by mistake: the login works again, but the worker is checked once more.
  { action: 'UNBLOCK', from: ['BLOCKED'], to: 'PENDING_VERIFICATION', roles: ['ADMIN'] },
];

/** These actions must come with a reason (shown to the worker, kept in audit_logs). */
export const WORKER_ACTIONS_NEEDING_REASON: readonly WorkerAction[] = [
  'REJECT',
  'SUSPEND',
  'BLOCK',
];

/** States with no way out: none since UNBLOCK. */
export const FINAL_WORKER_STATUSES: readonly WorkerStatus[] = [];

/** Only these workers appear in search, can be assigned bookings and go ONLINE. */
export const WORKABLE_WORKER_STATUSES: readonly WorkerStatus[] = ['APPROVED'];

/** The next status if `role` may take `action` on a worker in `from`, otherwise null (→ 409). */
export function canChangeWorkerStatus(
  from: WorkerStatus,
  action: WorkerAction,
  role: Role,
): WorkerStatus | null {
  const transition = WORKER_TRANSITIONS.find(
    (t) => t.action === action && t.from.includes(from) && t.roles.includes(actingRole(role)),
  );
  return transition ? transition.to : null;
}

/** Actions `role` may take on a worker in `status`, in table order (for buttons). */
export function availableWorkerActions(status: WorkerStatus, role: Role): WorkerAction[] {
  return WORKER_TRANSITIONS.filter(
    (t) => t.from.includes(status) && t.roles.includes(actingRole(role)),
  ).map((t) => t.action);
}

// ── POST /admin/workers/:id/{approve|reject|suspend|reinstate|block} ────

/** Body of reject, suspend and block (WORKER_ACTIONS_NEEDING_REASON). Approve/reinstate: no body. */
export const workerReasonBodySchema = z
  .object({
    reason: z.string().trim().min(1, 'কারণ লিখুন').max(255, 'কারণ ২৫৫ অক্ষরের মধ্যে লিখুন'),
  })
  .meta({ id: 'WorkerReasonBody' });
export type WorkerReasonBody = z.infer<typeof workerReasonBodySchema>;
