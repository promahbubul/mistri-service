const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Trimmed, with Bangla digits turned into English ones. */
export const toAsciiDigits = (value: string) =>
  value.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));

/** The api knows booking numbers and phones only in English digits, without spaces. */
export const searchText = (typed: string | undefined): string | undefined =>
  typed ? toAsciiDigits(typed).replace(/\s/g, '').toUpperCase() || undefined : undefined;

/**
 * A name, phone or code as the api can find it: Bangla digits become English, and a phone number
 * loses its spaces and dashes (they are stored as +8801…).
 */
export function personSearchText(typed: string | undefined): string | undefined {
  if (!typed) return undefined;
  const text = toAsciiDigits(typed);
  const isPhone = /^(\+?88)?[\s-]*0[\d\s-]*$/.test(text);
  return (isPhone ? text.replace(/[\s-]/g, '') : text) || undefined;
}
