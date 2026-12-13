import { describe, expect, it } from 'vitest';

import {
  BOOKING_ACTIONS,
  BOOKING_ACTION_BODY_SCHEMAS,
  BOOKING_ACTION_PATHS,
  BOOKING_MAX_FINAL_AMOUNT,
  BOOKING_MAX_PHOTOS,
  BOOKING_TRANSITIONS,
  assignBookingBodySchema,
  assignCandidateSchema,
  assignCandidatesQuerySchema,
  bookingActionPath,
  bookingReasonBodySchema,
  buildUploadKey,
  completeBookingBodySchema,
  confirmBookingBodySchema,
  emptyBookingActionBodySchema,
  resolveBookingBodySchema,
  schedulesClash,
  startBookingBodySchema,
} from './index.ts';

const WORKER = '0193b3c4-0000-7000-8000-0000000000aa';
const before = (n: number) =>
  buildUploadKey(
    'BOOKING_BEFORE',
    WORKER,
    `0194a1b2-0000-7000-8000-0000000000${String(n).padStart(2, '0')}`,
  );
const after = (n: number) =>
  buildUploadKey(
    'BOOKING_AFTER',
    WORKER,
    `0194a1b2-0000-7000-8000-0000000001${String(n).padStart(2, '0')}`,
  );

describe('BOOKING_ACTION_BODY_SCHEMAS', () => {
  it('has a body for every action', () => {
    expect(Object.keys(BOOKING_ACTION_BODY_SCHEMAS).sort()).toEqual([...BOOKING_ACTIONS].sort());
  });

  it('asks for a reason exactly where the state machine says one is needed', () => {
    for (const action of ['REJECT', 'UNASSIGN', 'DISPUTE', 'CANCEL'] as const) {
      expect(BOOKING_ACTION_BODY_SCHEMAS[action]).toBe(bookingReasonBodySchema);
    }
    expect(BOOKING_ACTION_BODY_SCHEMAS.ACCEPT).toBe(emptyBookingActionBodySchema);
  });
});

describe('bookingActionPath', () => {
  it('puts admin-only actions under /admin', () => {
    expect(bookingActionPath('ASSIGN', 'b1')).toBe('/admin/bookings/b1/assign');
    expect(bookingActionPath('UNASSIGN')).toBe('/admin/bookings/:id/unassign');
    expect(bookingActionPath('RESOLVE')).toBe('/admin/bookings/:id/resolve');
    expect(bookingActionPath('START', 'b1')).toBe('/bookings/b1/start');
    expect(BOOKING_ACTION_PATHS.CANCEL).toBe('/bookings/:id/cancel');
  });

  it('uses /admin only for actions no other role can take', () => {
    for (const action of BOOKING_ACTIONS) {
      const roles = new Set(
        BOOKING_TRANSITIONS.filter((t) => t.action === action).flatMap((t) => t.roles),
      );
      const adminOnly = roles.size === 1 && roles.has('ADMIN');
      expect(BOOKING_ACTION_PATHS[action].startsWith('/admin/')).toBe(adminOnly);
    }
  });
});

describe('bodies', () => {
  it('assign needs a worker id; an empty note is dropped', () => {
    expect(assignBookingBodySchema.parse({ workerId: WORKER, note: '  ' })).toEqual({
      workerId: WORKER,
    });
    expect(assignBookingBodySchema.safeParse({}).success).toBe(false);
  });

  it('reason must not be blank or too long', () => {
    expect(bookingReasonBodySchema.safeParse({ reason: ' ' }).success).toBe(false);
    expect(bookingReasonBodySchema.safeParse({ reason: 'x'.repeat(256) }).success).toBe(false);
    expect(bookingReasonBodySchema.parse({ reason: ' আসতে পারব না ' }).reason).toBe('আসতে পারব না');
  });

  it('start needs 1–5 different photos', () => {
    expect(startBookingBodySchema.safeParse({ mediaKeys: [] }).success).toBe(false);
    expect(startBookingBodySchema.safeParse({ mediaKeys: [before(1)] }).success).toBe(true);
    expect(startBookingBodySchema.safeParse({ mediaKeys: [before(1), before(1)] }).success).toBe(
      false,
    );
    const many = Array.from({ length: BOOKING_MAX_PHOTOS + 1 }, (_, i) => before(i + 1));
    expect(startBookingBodySchema.safeParse({ mediaKeys: many }).success).toBe(false);
  });

  it('complete needs a positive integer bill and after photos', () => {
    const ok = { finalAmount: 240_000, mediaKeys: [after(1)] };
    expect(completeBookingBodySchema.safeParse(ok).success).toBe(true);
    for (const finalAmount of [0, 2400.5, -1, BOOKING_MAX_FINAL_AMOUNT + 1]) {
      expect(completeBookingBodySchema.safeParse({ ...ok, finalAmount }).success).toBe(false);
    }
    expect(completeBookingBodySchema.safeParse({ ...ok, mediaKeys: [] }).success).toBe(false);
  });

  it('confirm takes how the customer paid, never bank transfer', () => {
    expect(confirmBookingBodySchema.safeParse({ paymentMethod: 'BKASH' }).success).toBe(true);
    expect(confirmBookingBodySchema.safeParse({ paymentMethod: 'BANK_TRANSFER' }).success).toBe(
      false,
    );
    expect(confirmBookingBodySchema.safeParse({}).success).toBe(false);
  });

  it('resolve needs a note and the payment method', () => {
    expect(
      resolveBookingBodySchema.safeParse({ note: 'গ্রাহকের সাথে কথা হয়েছে', paymentMethod: 'CASH' })
        .success,
    ).toBe(true);
    expect(resolveBookingBodySchema.safeParse({ note: '', paymentMethod: 'CASH' }).success).toBe(
      false,
    );
  });
});

describe('schedulesClash', () => {
  const at = '2026-12-12T04:00:00Z';
  it('is true inside the window and false at its edge', () => {
    expect(schedulesClash(at, '2026-12-12T06:59:00Z')).toBe(true);
    expect(schedulesClash(at, '2026-12-12T01:01:00Z')).toBe(true);
    expect(schedulesClash(at, '2026-12-12T07:00:00Z')).toBe(false);
    expect(schedulesClash(new Date(at), new Date(at))).toBe(true);
  });
});

describe('assign candidates', () => {
  it('reads includeOtherAreas as a real boolean', () => {
    expect(assignCandidatesQuerySchema.parse({ includeOtherAreas: 'false' })).toEqual({
      includeOtherAreas: false,
    });
    expect(assignCandidatesQuerySchema.parse({})).toEqual({});
  });

  it('adds phone, requested, area and clash info to the worker card', () => {
    const keys = Object.keys(assignCandidateSchema.shape);
    for (const key of ['phone', 'isRequested', 'inArea', 'clashingBookingNos', 'workerCode']) {
      expect(keys).toContain(key);
    }
  });
});
