import {
  BOOKING_MAX_DAYS_AHEAD,
  BOOKING_MAX_FINAL_AMOUNT,
  completeBookingBodySchema,
  createBookingBodySchema,
} from '@mistri/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dayOptions, dhakaToUtc, timeOptions } from './schedule';
import {
  bookingFormSchema,
  completeFormSchema,
  emptyBookingForm,
  formFieldOf,
  startFormSchema,
  toCompleteBody,
  toCreateBody,
} from './schemas';

// 2026-12-11 10:00 in Dhaka (04:00 UTC).
const NOW = new Date('2026-12-11T04:00:00.000Z');
const KEY =
  'booking-request/0193b3c4-0000-7000-8000-000000000101/0193b3c4-0000-7000-8000-000000000001';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('schedule', () => {
  it('turns a Dhaka day and time into UTC', () => {
    expect(dhakaToUtc('2026-12-12', '15:30')).toBe('2026-12-12T09:30:00.000Z');
    expect(dhakaToUtc('2026-12-12', '')).toBe('');
  });

  it('offers today and the next days, named in Bangla', () => {
    const days = dayOptions(NOW);
    expect(days).toHaveLength(BOOKING_MAX_DAYS_AHEAD);
    expect(days[0]).toEqual({ value: '2026-12-11', label: 'আজ, ১১/১২' });
    expect(days[1]?.label).toBe('আগামীকাল, ১২/১২');
    // 13 December 2026 is a Sunday.
    expect(days[2]?.label).toBe('রবিবার, ১৩/১২');
  });

  it('greys out slots less than an hour away', () => {
    const today = timeOptions('2026-12-11', NOW);
    expect(today.find((slot) => slot.value === '10:30')?.disabled).toBe(true);
    expect(today.find((slot) => slot.value === '11:00')).toMatchObject({
      label: 'সকাল ১১:০০',
      disabled: false,
    });
    expect(timeOptions('2026-12-12', NOW).every((slot) => !slot.disabled)).toBe(true);
  });
});

describe('booking form', () => {
  const filled = {
    ...emptyBookingForm({ requestedWorkerId: '0193b3c4-0000-7000-8000-000000002001' }),
    skillId: 1,
    areaId: 2,
    address: 'বাসা ৫, কলেজ রোড',
    description: 'বাথরুমের কল দিয়ে পানি পড়ে।',
    day: '2026-12-12',
    time: '10:00',
    photos: [{ key: KEY, previewUrl: 'blob:1' }],
  };

  it('needs skill, area, address, description, day and time', () => {
    const result = bookingFormSchema.safeParse(emptyBookingForm({}));
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining(['skillId', 'areaId', 'address', 'description', 'day', 'time']),
    );
  });

  it('says why a time is not bookable, even while other fields are empty', () => {
    const result = bookingFormSchema.safeParse({
      ...emptyBookingForm({}),
      day: '2026-12-11',
      time: '10:30',
    });
    const time = result.error?.issues.find((issue) => issue.path.join('.') === 'time');
    expect(time?.message).toBe('এখন থেকে অন্তত 60 মিনিট পরের সময় দিন');
  });

  it('builds a body the api accepts', () => {
    const body = toCreateBody(bookingFormSchema.parse(filled));
    expect(body).toMatchObject({
      skillId: 1,
      areaId: 2,
      scheduledAt: '2026-12-12T04:00:00.000Z',
      mediaKeys: [KEY],
      requestedWorkerId: '0193b3c4-0000-7000-8000-000000002001',
    });
    expect(createBookingBodySchema.safeParse(body).success).toBe(true);
  });

  it('places api field errors on the form', () => {
    expect(formFieldOf('scheduledAt')).toBe('time');
    expect(formFieldOf('mediaKeys.2')).toBe('photos');
    expect(formFieldOf('requestedWorkerId')).toBeNull();
  });
});

describe('worker forms', () => {
  it('start needs a photo', () => {
    expect(startFormSchema.safeParse({ photos: [] }).error?.issues[0]?.message).toBe(
      'কাজের আগের অন্তত একটা ছবি দিন',
    );
  });

  it('reads the bill in Bangla digits as poisha', () => {
    const data = completeFormSchema.parse({
      amount: ' ১৫০০ ',
      photos: [{ key: KEY, previewUrl: 'blob:1' }],
      note: '  ',
    });
    const body = toCompleteBody(data);
    expect(body).toEqual({ finalAmount: 150_000, mediaKeys: [KEY], note: undefined });
    expect(completeBookingBodySchema.safeParse(body).success).toBe(true);
  });

  it('refuses an empty, odd or huge bill', () => {
    const message = (amount: string) =>
      completeFormSchema
        .safeParse({ amount, photos: [], note: '' })
        .error?.issues.find((issue) => issue.path[0] === 'amount')?.message;
    expect(message('')).toBe('মোট বিল লিখুন');
    expect(message('১৫০০.৫০')).toBe('শুধু টাকার অঙ্ক লিখুন');
    expect(message('0')).toBe('মোট বিল লিখুন');
    expect(message(String(BOOKING_MAX_FINAL_AMOUNT / 100 + 1))).toBe(
      'বিলের পরিমাণ ঠিক আছে কিনা দেখুন',
    );
  });
});
