import { toBanglaDigits } from '@mistri/shared';

const MAX_STEPS = 4;

/**
 * Round axis marks from 0 to just above `max`, at most five of them. `unit` is the smallest step:
 * 1 for counts, 100 for poisha so the axis shows whole taka.
 */
export function axisTicks(max: number, unit = 1): number[] {
  const highest = max / unit;
  const roughStep = Math.max(highest / MAX_STEPS, 1);
  const power = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 5].find((n) => n * power >= roughStep) ?? 10) * power;
  const steps = Math.max(1, Math.ceil(highest / step));
  return Array.from({ length: steps + 1 }, (_, i) => i * step * unit);
}

const SHORT_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

/** "2026-12" or "2026-12-05" → "ডিসে" */
export const shortMonth = (key: string) => SHORT_MONTHS[Number(key.slice(5, 7)) - 1] ?? key;

/** "2026-12-05" → "৫ ডিসে" */
export const shortDay = (date: string) =>
  `${toBanglaDigits(Number(date.slice(8, 10)))} ${shortMonth(date)}`;
