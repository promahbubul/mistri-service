/**
 * Display helpers shared by web and mobile. They are pure and do not use Intl,
 * because Intl's Bangla support varies across Hermes/Android versions.
 */

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/** "2,400" → "২,৪০০". Non-digit characters are kept. */
export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

/** South Asian grouping: 1200000 → "12,00,000". */
function groupSouthAsian(integer: string): string {
  if (integer.length <= 3) return integer;
  const last3 = integer.slice(-3);
  const rest = integer.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

export interface FormatTakaOptions {
  /** Use Bangla digits (default true). */
  banglaDigits?: boolean;
}

/**
 * Format poisha as taka: 240000 → "৳২,৪০০", 6000050 → "৳৬০,০০০.৫০".
 * Paisa are shown only when non-zero.
 */
export function formatTaka(
  poisha: number,
  { banglaDigits = true }: FormatTakaOptions = {},
): string {
  if (!Number.isInteger(poisha))
    throw new TypeError('formatTaka expects an integer number of poisha');
  const sign = poisha < 0 ? '-' : '';
  const abs = Math.abs(poisha);
  const taka = groupSouthAsian(String(Math.floor(abs / 100)));
  const paisa = abs % 100;
  const text = `${sign}৳${taka}${paisa ? `.${String(paisa).padStart(2, '0')}` : ''}`;
  return banglaDigits ? toBanglaDigits(text) : text;
}

/** "+8801712345678" → "01712345678" (for display and tel: links). */
export function formatPhoneLocal(e164: string): string {
  return e164.startsWith('+88') ? e164.slice(3) : e164;
}
