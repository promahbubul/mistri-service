/**
 * Picking when the worker should come: a day (today … 30 days ahead) and a half-hour slot, both
 * in Asia/Dhaka (always UTC+6), turned into the UTC time the api wants.
 */
import { BOOKING_MAX_DAYS_AHEAD, scheduleProblem, toBanglaDigits } from '@/contracts';

import { formatTime } from '@/lib/format';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Workers come between 8 in the morning and 8 in the evening. */
const FIRST_HOUR = 8;
const LAST_HOUR = 20;

const WEEKDAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'] as const;

export interface ScheduleOption {
  /** "2026-12-12" for a day, "15:30" for a time. */
  value: string;
  label: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-12" + "15:30" (Dhaka) → "2026-12-12T09:30:00.000Z" */
export function dhakaToUtc(day: string, time: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const ms = Date.UTC(year ?? NaN, (month ?? NaN) - 1, date ?? NaN, hour ?? NaN, minute ?? NaN);
  return Number.isNaN(ms) ? '' : new Date(ms - DHAKA_OFFSET_MS).toISOString();
}

/** The other way round: the day and time in Dhaka of a UTC time. */
export function dhakaDayTime(at: string): { day: string; time: string } {
  const dhaka = new Date(Date.parse(at) + DHAKA_OFFSET_MS).toISOString();
  return { day: dhaka.slice(0, 10), time: dhaka.slice(11, 16) };
}

/** Today in Dhaka, then every day up to BOOKING_MAX_DAYS_AHEAD. */
export function dayOptions(now: Date): ScheduleOption[] {
  return Array.from({ length: BOOKING_MAX_DAYS_AHEAD }, (_, i) => {
    const dhaka = new Date(now.getTime() + DHAKA_OFFSET_MS + i * DAY_MS);
    const value = `${dhaka.getUTCFullYear()}-${pad(dhaka.getUTCMonth() + 1)}-${pad(dhaka.getUTCDate())}`;
    const date = toBanglaDigits(`${dhaka.getUTCDate()}/${dhaka.getUTCMonth() + 1}`);
    const name = i === 0 ? 'আজ' : i === 1 ? 'আগামীকাল' : `${WEEKDAYS[dhaka.getUTCDay()]}বার`;
    return { value, label: `${name}, ${date}` };
  });
}

export interface TimeOption extends ScheduleOption {
  /** Too soon (or too far) on that day; shown but cannot be picked. */
  disabled: boolean;
}

const customerBlocked = (at: string, now: Date) => scheduleProblem(at, now) !== null;

/**
 * Half-hour slots of `day`, each marked whether it can still be booked at `now`. The staff may
 * book sooner than a customer, so they pass their own `blocked`.
 */
export function timeOptions(day: string, now: Date, blocked = customerBlocked): TimeOption[] {
  const slots: TimeOption[] = [];
  for (let hour = FIRST_HOUR; hour <= LAST_HOUR; hour += 1) {
    for (const minute of hour === LAST_HOUR ? [0] : [0, 30]) {
      const value = `${pad(hour)}:${pad(minute)}`;
      const at = dhakaToUtc(day, value);
      slots.push({
        value,
        label: at ? formatTime(at) : value,
        disabled: !at || blocked(at, now),
      });
    }
  }
  return slots;
}
