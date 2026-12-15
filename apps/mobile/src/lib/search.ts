const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Trimmed, with Bangla digits turned into English ones. */
export const toAsciiDigits = (value: string) =>
  value.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));

/** The api knows booking numbers and phones only in English digits, without spaces. */
export const searchText = (typed: string | undefined): string | undefined =>
  typed ? toAsciiDigits(typed).replace(/\s/g, '').toUpperCase() || undefined : undefined;
