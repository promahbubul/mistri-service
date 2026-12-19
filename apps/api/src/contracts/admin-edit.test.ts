import { describe, expect, it } from 'vitest';

import {
  BOOKING_STATUSES,
  ON_BEHALF_ACTIONS,
  STAFF_TOO_SOON_MESSAGE,
  adminUpdateBookingBodySchema,
  adminUpdateOrderBodySchema,
  canTransition,
  editableBookingFields,
  editableOrderFields,
  onBehalfActionPath,
  staffScheduleProblem,
} from './index.ts';

const NOW = new Date('2026-12-20T06:00:00.000Z');
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe('what the staff may correct', () => {
  it('a booking: the time before the work, the bill between complete and confirm', () => {
    const open = (field: 'details' | 'scheduledAt' | 'finalAmount') =>
      BOOKING_STATUSES.filter((status) => editableBookingFields(status)[field]);
    expect(open('scheduledAt')).toEqual(['PENDING', 'ASSIGNED', 'ACCEPTED']);
    expect([...open('finalAmount')].sort()).toEqual(['COMPLETED', 'DISPUTED']);
    expect(open('details')).not.toContain('CONFIRMED');
    expect(open('details')).not.toContain('CANCELLED');
  });

  it('an order: quantities only for an unconfirmed cash order', () => {
    const order = {
      status: 'PLACED',
      deliveryMethod: 'PICKUP',
      paymentMethod: 'CASH',
    } as const;
    expect(editableOrderFields(order)).toEqual({ contact: true, address: false, items: true });
    expect(editableOrderFields({ ...order, paymentMethod: 'BKASH' }).items).toBe(false);
    expect(editableOrderFields({ ...order, status: 'CONFIRMED' }).items).toBe(false);
    expect(editableOrderFields({ ...order, status: 'DELIVERED' }).contact).toBe(false);
  });

  it('needs at least one change', () => {
    expect(adminUpdateBookingBodySchema.safeParse({}).success).toBe(false);
    expect(adminUpdateOrderBodySchema.safeParse({}).success).toBe(false);
    expect(adminUpdateOrderBodySchema.parse({ note: ' ' })).toEqual({ note: null });
  });
});

describe('staffScheduleProblem', () => {
  it('allows right now, but not the past or too far ahead', () => {
    expect(staffScheduleProblem(at(0), NOW)).toBeNull();
    expect(staffScheduleProblem(at(-10), NOW)).toBeNull();
    expect(staffScheduleProblem(at(-20), NOW)).toBe(STAFF_TOO_SOON_MESSAGE);
    expect(staffScheduleProblem(at(31 * 24 * 60), NOW)).not.toBeNull();
    expect(staffScheduleProblem('x', NOW)).not.toBeNull();
  });
});

describe("the worker's steps under /admin", () => {
  it('are allowed for the staff and have their own routes', () => {
    expect(canTransition('ASSIGNED', 'ACCEPT', 'MANAGER')).toBe('ACCEPTED');
    expect(ON_BEHALF_ACTIONS.map((action) => onBehalfActionPath(action, 'b1'))).toEqual([
      '/admin/bookings/b1/accept',
      '/admin/bookings/b1/start',
      '/admin/bookings/b1/complete',
    ]);
  });
});
