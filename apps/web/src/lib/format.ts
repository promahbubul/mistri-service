/**
 * Display formatting for the web app. Money and digits come from src/contracts so web and
 * mobile show the same text; this file only adds dates and times in Asia/Dhaka.
 *
 * Dates are formatted by hand instead of Intl, like the contracts' formatTaka: the output must
 * match on every browser and on the mobile app. Bangladesh has no daylight saving, so Asia/Dhaka
 * is always UTC+6.
 */
import { toBanglaDigits } from '@/contracts';

export { formatPhoneLocal, formatTaka, toBanglaDigits } from '@/contracts';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
] as const;

/** Wall-clock parts of `value` in Asia/Dhaka. Accepts a Date or an ISO string from the API. */
function dhakaParts(value: Date | string) {
  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) throw new TypeError(`Not a valid date: ${String(value)}`);
  const dhaka = new Date(ms + DHAKA_OFFSET_MS);
  return {
    year: dhaka.getUTCFullYear(),
    month: dhaka.getUTCMonth(),
    day: dhaka.getUTCDate(),
    hour: dhaka.getUTCHours(),
    minute: dhaka.getUTCMinutes(),
  };
}

/** How Bangla speakers name the part of the day; the clock itself is 12-hour. */
function partOfDay(hour: number): string {
  if (hour >= 4 && hour < 6) return 'ভোর';
  if (hour >= 6 && hour < 12) return 'সকাল';
  if (hour >= 12 && hour < 15) return 'দুপুর';
  if (hour >= 15 && hour < 18) return 'বিকাল';
  if (hour >= 18 && hour < 20) return 'সন্ধ্যা';
  return 'রাত';
}

/** "2026-12-12T09:30:00Z" → "১২ ডিসেম্বর ২০২৬" */
export function formatDate(value: Date | string): string {
  const { year, month, day } = dhakaParts(value);
  return toBanglaDigits(`${day} ${BN_MONTHS[month]} ${year}`);
}

/** A month key from the API: "2026-12" → "ডিসেম্বর ২০২৬" */
export function formatMonth(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const name = BN_MONTHS[(month ?? 0) - 1];
  if (!year || !name) throw new TypeError(`Not a valid month: ${monthKey}`);
  return `${name} ${toBanglaDigits(String(year))}`;
}

/** "2026-12-12T09:30:00Z" → "বিকাল ৩:৩০" */
export function formatTime(value: Date | string): string {
  const { hour, minute } = dhakaParts(value);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return toBanglaDigits(`${partOfDay(hour)} ${hour12}:${String(minute).padStart(2, '0')}`);
}

/** "2026-12-12T09:30:00Z" → "১২ ডিসেম্বর ২০২৬, বিকাল ৩:৩০" */
export function formatDateTime(value: Date | string): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

/** Today's date in Asia/Dhaka as "YYYY-MM-DD", the value a date field holds. */
export function todayInDhaka(): string {
  const { year, month, day } = dhakaParts(new Date());
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
