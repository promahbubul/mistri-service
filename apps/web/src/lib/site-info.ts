/**
 * How people reach the office. Set in the environment, so nothing here is made up: a missing value
 * is undefined and the pages say that it is coming. Next.js needs each name written out in full.
 */
const set = (value: string | undefined) => value?.trim() || undefined;

/** E.164, e.g. +8801… */
export const SUPPORT_PHONE = set(process.env.NEXT_PUBLIC_SUPPORT_PHONE);
export const SUPPORT_EMAIL = set(process.env.NEXT_PUBLIC_SUPPORT_EMAIL);
export const SUPPORT_HOURS = set(process.env.NEXT_PUBLIC_SUPPORT_HOURS);
export const OFFICE_ADDRESS = set(process.env.NEXT_PUBLIC_OFFICE_ADDRESS);
