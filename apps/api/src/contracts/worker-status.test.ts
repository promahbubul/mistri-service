import { describe, expect, it } from 'vitest';

import {
  FINAL_WORKER_STATUSES,
  ROLES,
  actingRole,
  WORKER_ACTIONS,
  WORKER_ACTIONS_NEEDING_REASON,
  WORKER_ACTION_LABELS,
  WORKER_STATUSES,
  WORKER_TRANSITIONS,
  availableWorkerActions,
  canChangeWorkerStatus,
  workerReasonBodySchema,
} from './index.ts';

/** The approved table (M10), written out by hand on purpose. Everything else must be refused. */
const ALLOWED: Record<string, string> = {
  'PENDING_VERIFICATION:APPROVE:ADMIN': 'APPROVED',
  'PENDING_VERIFICATION:REJECT:ADMIN': 'REJECTED',
  'REJECTED:REAPPLY:WORKER': 'PENDING_VERIFICATION',
  'APPROVED:SUSPEND:ADMIN': 'SUSPENDED',
  'SUSPENDED:REINSTATE:ADMIN': 'APPROVED',
  'PENDING_VERIFICATION:BLOCK:ADMIN': 'BLOCKED',
  'APPROVED:BLOCK:ADMIN': 'BLOCKED',
  'REJECTED:BLOCK:ADMIN': 'BLOCKED',
  'SUSPENDED:BLOCK:ADMIN': 'BLOCKED',
  'BLOCKED:UNBLOCK:ADMIN': 'PENDING_VERIFICATION',
};

const every = WORKER_STATUSES.flatMap((from) =>
  WORKER_ACTIONS.flatMap((action) => ROLES.map((role) => ({ from, action, role }))),
);

describe('canChangeWorkerStatus', () => {
  it.each(every)('$from + $action by $role', ({ from, action, role }) => {
    expect(canChangeWorkerStatus(from, action, role)).toBe(
      ALLOWED[`${from}:${action}:${actingRole(role)}`] ?? null,
    );
  });

  it('never lets a customer change a worker account', () => {
    expect(WORKER_TRANSITIONS.some((t) => t.roles.includes('CUSTOMER'))).toBe(false);
  });

  it('has no way out of a final status', () => {
    for (const status of FINAL_WORKER_STATUSES) {
      for (const role of ROLES) expect(availableWorkerActions(status, role)).toEqual([]);
    }
  });
});

describe('availableWorkerActions', () => {
  it('shows approve, reject and block for a new application', () => {
    expect(availableWorkerActions('PENDING_VERIFICATION', 'ADMIN')).toEqual([
      'APPROVE',
      'REJECT',
      'BLOCK',
    ]);
  });

  it('lets only the worker reapply after rejection', () => {
    expect(availableWorkerActions('REJECTED', 'WORKER')).toEqual(['REAPPLY']);
    expect(availableWorkerActions('REJECTED', 'ADMIN')).toEqual(['BLOCK']);
  });
});

describe('reasons and labels', () => {
  it('needs a reason to reject, suspend or block', () => {
    expect(WORKER_ACTIONS_NEEDING_REASON).toEqual(['REJECT', 'SUSPEND', 'BLOCK']);
    expect(workerReasonBodySchema.safeParse({ reason: 'NID-এর ছবি অস্পষ্ট' }).success).toBe(true);
    const result = workerReasonBodySchema.safeParse({ reason: '  ' });
    expect(result.error?.issues[0]?.message).toBe('কারণ লিখুন');
    expect(workerReasonBodySchema.safeParse({}).success).toBe(false);
  });

  it('has a Bangla button label for every action', () => {
    for (const action of WORKER_ACTIONS) expect(WORKER_ACTION_LABELS[action]).toMatch(/\S/);
  });
});
