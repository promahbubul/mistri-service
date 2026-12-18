import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  BOOKING_MAX_PHOTOS,
  BOOKING_SCOPES,
  BOOKING_SCOPE_LABELS,
  BOOKING_STATUSES,
  ROLES,
  adminListBookingsQuerySchema,
  bookingNoSchema,
  bookingSchema,
  bookingStatusesForScope,
  buildBookingNo,
  buildUploadKey,
  canSeeContact,
  createBookingBodySchema,
  isSchedulable,
  listBookingsQuerySchema,
  scheduleProblem,
} from './index.ts';

const USER = '0193b3c4-0000-7000-8000-000000000001';
const photo = (n: number) =>
  buildUploadKey(
    'BOOKING_REQUEST',
    USER,
    `0194a1b2-0000-7000-8000-0000000000${String(n).padStart(2, '0')}`,
  );

const validBooking = {
  skillId: 1,
  areaId: 4,
  address: 'বাড়ি ১২, কলেজ রোড',
  description: 'তিনটা রুমের ওয়্যারিং বদলাতে হবে',
  scheduledAt: '2026-12-12T04:00:00.000Z',
};

describe('buildBookingNo', () => {
  it('uses the Dhaka year and six digits', () => {
    expect(buildBookingNo(123, new Date('2026-06-01T00:00:00Z'))).toBe('B26-000123');
    // 31 Dec 20:00 UTC is already 1 Jan in Dhaka.
    expect(buildBookingNo(1, new Date('2026-12-31T20:00:00Z'))).toBe('B27-000001');
    expect(bookingNoSchema.safeParse(buildBookingNo(999_999, new Date())).success).toBe(true);
  });

  it('rejects malformed numbers', () => {
    for (const value of ['B26-123', 'b26-000123', 'B2026-000123', '26-000123']) {
      expect(bookingNoSchema.safeParse(value).success).toBe(false);
    }
  });
});

describe('scheduleProblem / isSchedulable', () => {
  const now = new Date('2026-12-10T06:00:00Z');
  const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

  it('needs at least an hour of lead time', () => {
    expect(scheduleProblem(minutes(59), now)).toBe('TOO_SOON');
    expect(scheduleProblem(minutes(-10), now)).toBe('TOO_SOON');
    expect(scheduleProblem(minutes(60), now)).toBeNull();
  });

  it('allows up to 30 days ahead', () => {
    expect(isSchedulable(minutes(30 * 24 * 60), now)).toBe(true);
    expect(scheduleProblem(minutes(30 * 24 * 60 + 1), now)).toBe('TOO_FAR');
  });

  it('accepts ISO strings and flags garbage', () => {
    expect(isSchedulable('2026-12-11T06:00:00Z', now)).toBe(true);
    expect(scheduleProblem('not a date', now)).toBe('INVALID');
  });
});

describe('canSeeContact', () => {
  const visible = new Set(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED']);

  it.each(BOOKING_STATUSES.flatMap((status) => ROLES.map((role) => ({ status, role }))))(
    '$status for $role',
    ({ status, role }) => {
      expect(canSeeContact(status, role)).toBe(
        role === 'ADMIN' || role === 'MANAGER' || visible.has(status),
      );
    },
  );
});

describe('createBookingBodySchema', () => {
  it('accepts a minimal booking and defaults to no photos', () => {
    const data = createBookingBodySchema.parse(validBooking);
    expect(data.mediaKeys).toEqual([]);
    expect(data.location).toBeUndefined();
  });

  it('accepts a map pin, photos and a requested worker', () => {
    const result = createBookingBodySchema.safeParse({
      ...validBooking,
      location: { lat: 24.6312, lng: 90.2731 },
      mediaKeys: [photo(1), photo(2)],
      requestedWorkerId: '0193b3c4-0000-7000-8000-0000000000aa',
    });
    expect(result.success).toBe(true);
  });

  it('refuses half or out-of-country pins', () => {
    for (const location of [{ lat: 24.6 }, { lat: 90.27, lng: 24.63 }, { lat: 0, lng: 0 }]) {
      expect(createBookingBodySchema.safeParse({ ...validBooking, location }).success).toBe(false);
    }
  });

  it('limits photos and refuses duplicates', () => {
    const many = Array.from({ length: BOOKING_MAX_PHOTOS + 1 }, (_, i) => photo(i + 1));
    expect(createBookingBodySchema.safeParse({ ...validBooking, mediaKeys: many }).success).toBe(
      false,
    );
    expect(
      createBookingBodySchema.safeParse({ ...validBooking, mediaKeys: [photo(1), photo(1)] })
        .success,
    ).toBe(false);
  });

  it('needs a real address, description and time', () => {
    for (const patch of [
      { address: '   ' },
      { description: 'ঠিক করুন' },
      { scheduledAt: '12/12/2026' },
      { skillId: 0 },
    ]) {
      expect(createBookingBodySchema.safeParse({ ...validBooking, ...patch }).success).toBe(false);
    }
  });
});

describe('list queries', () => {
  it('splits statuses into active and past without overlap', () => {
    const active = bookingStatusesForScope('active');
    const past = bookingStatusesForScope('past');
    expect(past).toEqual(['CONFIRMED', 'CANCELLED']);
    expect([...active, ...past].sort()).toEqual([...BOOKING_STATUSES].sort());
    expect(Object.keys(BOOKING_SCOPE_LABELS).sort()).toEqual([...BOOKING_SCOPES].sort());
  });

  it('parses the customer and worker list query', () => {
    expect(listBookingsQuerySchema.parse({ scope: 'active' })).toEqual({
      scope: 'active',
      limit: 20,
    });
    expect(listBookingsQuerySchema.safeParse({ scope: 'old' }).success).toBe(false);
  });

  it('parses the admin filters and checks the date range', () => {
    expect(
      adminListBookingsQuerySchema.parse({
        status: 'PENDING',
        skill: '2',
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-02T00:00:00.000Z',
        q: ' B26-000123 ',
      }),
    ).toMatchObject({ status: 'PENDING', skill: 2, q: 'B26-000123', limit: 20 });
    expect(
      adminListBookingsQuerySchema.safeParse({
        from: '2026-12-02T00:00:00Z',
        to: '2026-12-01T00:00:00Z',
      }).success,
    ).toBe(false);
  });
});

describe('bookingSchema', () => {
  it('parses a pending booking without a worker', () => {
    const booking = {
      id: '0193b3c4-0000-7000-8000-0000000000b1',
      bookingNo: 'B26-000123',
      status: 'PENDING',
      skill: {
        id: 1,
        slug: 'electrician',
        nameBn: 'ইলেকট্রিশিয়ান',
        nameEn: 'Electrician',
        icon: 'zap',
        imageUrl: null,
        group: 'MISTRI',
        isRemote: false,
      },
      area: {
        id: 4,
        nameBn: 'ফুলবাড়িয়া পৌরসভা',
        nameEn: null,
        type: 'MUNICIPALITY',
        parentId: null,
      },
      scheduledAt: validBooking.scheduledAt,
      finalAmount: null,
      worker: null,
      createdAt: '2026-12-10T06:00:00.000Z',
      address: validBooking.address,
      location: null,
      description: validBooking.description,
      customer: { id: USER, name: 'রহিমা', phone: null },
      requestedWorker: null,
      media: [],
      timeline: [
        {
          fromStatus: null,
          toStatus: 'PENDING',
          changedBy: { id: USER, name: 'রহিমা', role: 'CUSTOMER' },
          note: null,
          createdAt: '2026-12-10T06:00:00.000Z',
        },
      ],
      cancelledReason: null,
      assignedAt: null,
      acceptedAt: null,
      startedAt: null,
      completedAt: null,
      confirmedAt: null,
      cancelledAt: null,
      actions: ['CANCEL'],
    };
    expect(bookingSchema.safeParse(booking).success).toBe(true);
    expect(bookingSchema.safeParse({ ...booking, actions: ['FLY'] }).success).toBe(false);
  });
});

describe('error codes', () => {
  it('include the booking codes', () => {
    for (const code of ['BOOKING_NOT_FOUND', 'BOOKING_STATUS_CONFLICT', 'WORKER_SCHEDULE_CLASH']) {
      expect(API_ERROR_CODES).toContain(code);
    }
  });
});
