import { describe, expect, it } from 'vitest';

import {
  BOOKING_ACTIONS,
  BOOKING_ACTION_LABELS,
  BOOKING_STATUSES,
  BOOKING_TRANSITIONS,
  FINAL_BOOKING_STATUSES,
  ROLES,
  actingRole,
  availableActions,
  canTransition,
} from './index.ts';

/**
 * The approved table (M9), written out by hand on purpose: every allowed
 * `from:action:role` and its result. Everything else must be refused.
 */
const ALLOWED: Record<string, string> = {
  'PENDING:ASSIGN:ADMIN': 'ASSIGNED',
  'ASSIGNED:ACCEPT:WORKER': 'ACCEPTED',
  'ASSIGNED:ACCEPT:ADMIN': 'ACCEPTED',
  'ASSIGNED:REJECT:WORKER': 'PENDING',
  'ASSIGNED:UNASSIGN:ADMIN': 'PENDING',
  'ACCEPTED:UNASSIGN:ADMIN': 'PENDING',
  'ACCEPTED:START:WORKER': 'IN_PROGRESS',
  'ACCEPTED:START:ADMIN': 'IN_PROGRESS',
  'IN_PROGRESS:COMPLETE:WORKER': 'COMPLETED',
  'IN_PROGRESS:COMPLETE:ADMIN': 'COMPLETED',
  'COMPLETED:CONFIRM:CUSTOMER': 'CONFIRMED',
  'COMPLETED:CONFIRM:ADMIN': 'CONFIRMED',
  'COMPLETED:DISPUTE:CUSTOMER': 'DISPUTED',
  'DISPUTED:RESOLVE:ADMIN': 'CONFIRMED',
  'PENDING:CANCEL:CUSTOMER': 'CANCELLED',
  'PENDING:CANCEL:ADMIN': 'CANCELLED',
  'ASSIGNED:CANCEL:CUSTOMER': 'CANCELLED',
  'ASSIGNED:CANCEL:ADMIN': 'CANCELLED',
  'ACCEPTED:CANCEL:CUSTOMER': 'CANCELLED',
  'ACCEPTED:CANCEL:ADMIN': 'CANCELLED',
  'IN_PROGRESS:CANCEL:ADMIN': 'CANCELLED',
  'DISPUTED:CANCEL:ADMIN': 'CANCELLED',
};

const combos = BOOKING_STATUSES.flatMap((from) =>
  BOOKING_ACTIONS.flatMap((action) => ROLES.map((role) => ({ from, action, role }))),
);

describe('canTransition', () => {
  it('checks all 8 × 10 × 4 = 320 combinations', () => {
    expect(combos).toHaveLength(320);
  });

  it.each(combos)('$from → $action by $role', ({ from, action, role }) => {
    expect(canTransition(from, action, role)).toBe(
      ALLOWED[`${from}:${action}:${actingRole(role)}`] ?? null,
    );
  });

  it('allows exactly the approved transitions', () => {
    const allowed = combos.filter((c) => canTransition(c.from, c.action, c.role) !== null);
    // A MANAGER may do what the ADMIN may.
    const adminRows = Object.keys(ALLOWED).filter((key) => key.endsWith(':ADMIN')).length;
    expect(allowed).toHaveLength(Object.keys(ALLOWED).length + adminRows);
  });
});

describe('rules from the story', () => {
  it('a worker can never cancel; they reject before accepting or call the admin', () => {
    for (const status of BOOKING_STATUSES)
      expect(canTransition(status, 'CANCEL', 'WORKER')).toBe(null);
  });

  it('a customer cannot cancel once the work has started', () => {
    expect(canTransition('IN_PROGRESS', 'CANCEL', 'CUSTOMER')).toBe(null);
    expect(canTransition('COMPLETED', 'CANCEL', 'CUSTOMER')).toBe(null);
  });

  it('final states have no way out', () => {
    for (const status of FINAL_BOOKING_STATUSES)
      for (const role of ROLES) expect(availableActions(status, role)).toEqual([]);
  });

  it('every non-final state has at least one way forward', () => {
    for (const status of BOOKING_STATUSES.filter((s) => !FINAL_BOOKING_STATUSES.includes(s)))
      expect(ROLES.some((role) => availableActions(status, role).length > 0)).toBe(true);
  });
});

describe('availableActions (buttons)', () => {
  it.each([
    ['PENDING', 'ADMIN', ['ASSIGN', 'CANCEL']],
    ['PENDING', 'CUSTOMER', ['CANCEL']],
    ['ASSIGNED', 'WORKER', ['ACCEPT', 'REJECT']],
    ['ACCEPTED', 'ADMIN', ['UNASSIGN', 'START', 'CANCEL']],
    ['ACCEPTED', 'WORKER', ['START']],
    ['COMPLETED', 'CUSTOMER', ['CONFIRM', 'DISPUTE']],
    ['COMPLETED', 'WORKER', []],
    ['DISPUTED', 'ADMIN', ['RESOLVE', 'CANCEL']],
  ] as const)('%s for %s → %j', (status, role, expected) => {
    expect(availableActions(status, role)).toEqual(expected);
  });
});

describe('table and labels', () => {
  it('every action is used and has a Bangla label', () => {
    for (const action of BOOKING_ACTIONS) {
      expect(BOOKING_TRANSITIONS.some((t) => t.action === action)).toBe(true);
      expect(BOOKING_ACTION_LABELS[action]).toBeTruthy();
    }
  });

  it('no two rows give the same role the same action from the same status', () => {
    const seen = new Set<string>();
    for (const t of BOOKING_TRANSITIONS)
      for (const from of t.from)
        for (const role of t.roles) {
          const key = `${from}:${t.action}:${role}`;
          expect(seen.has(key)).toBe(false);
          seen.add(key);
        }
  });
});
