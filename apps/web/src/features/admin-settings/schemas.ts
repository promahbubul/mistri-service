import {
  commissionSettingsSchema,
  updateShopSettingsBodySchema,
  type CommissionSettings,
  type ShopSettings,
  type UpdateCommissionSettingsBody,
} from '@mistri/shared';
import { z } from 'zod';

import { toAsciiDigits } from '@/features/commissions/schemas';

/**
 * "12.5" → 1250. Percent → basis points and taka → poisha are both × 100. Built from the digits,
 * not by multiplying, so there is no floating point money.
 */
export function hundredths(value: string): number {
  const [whole = '0', fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** A number typed in Bangla or English digits; commas are ignored. */
export const typed = (pattern: RegExp, message: string) =>
  z
    .string()
    .transform((value) => toAsciiDigits(value).replaceAll(',', ''))
    .pipe(z.string().min(1, 'এই ঘরটা খালি রাখা যাবে না').regex(pattern, message));

export const UP_TO_2_DECIMALS = /^\d{1,12}(\.\d{1,2})?$/;

/** The form types percent, taka and days; the output is the api's settings (its own limits). */
export const commissionSettingsFormSchema = z.object({
  defaultRateBps: typed(UP_TO_2_DECIMALS, 'শতকরা হার সংখ্যায় লিখুন, যেমন ১০ বা ১২.৫')
    .transform(hundredths)
    .pipe(commissionSettingsSchema.shape.defaultRateBps),
  dueLimitPoisha: typed(UP_TO_2_DECIMALS, 'টাকার পরিমাণ সংখ্যায় লিখুন, যেমন ৫০০০')
    .transform(hundredths)
    .pipe(commissionSettingsSchema.shape.dueLimitPoisha),
  dueMaxDays: typed(/^\d{1,6}$/, 'কত দিন, পূর্ণ সংখ্যায় লিখুন')
    .transform(Number)
    .pipe(commissionSettingsSchema.shape.dueMaxDays),
});
export type CommissionSettingsFormValues = z.input<typeof commissionSettingsFormSchema>;

export const toFormValues = (settings: CommissionSettings): CommissionSettingsFormValues => ({
  defaultRateBps: String(settings.defaultRateBps / 100),
  dueLimitPoisha: String(settings.dueLimitPoisha / 100),
  dueMaxDays: String(settings.dueMaxDays),
});

/** The form types taka; the output is the api's, with its own limit. */
export const shopSettingsFormSchema = z.object({
  homeDeliveryFee: typed(UP_TO_2_DECIMALS, 'টাকার পরিমাণ সংখ্যায় লিখুন, যেমন ৬০')
    .transform(hundredths)
    .pipe(updateShopSettingsBodySchema.shape.homeDeliveryFee),
});
export type ShopSettingsFormValues = z.input<typeof shopSettingsFormSchema>;

export const toShopForm = ({ homeDeliveryFee }: ShopSettings): ShopSettingsFormValues => ({
  homeDeliveryFee: String(homeDeliveryFee / 100),
});

/** Only what differs, so another admin's change to the other fields is kept. Null when nothing. */
export function changedSettings(
  saved: CommissionSettings,
  next: CommissionSettings,
): UpdateCommissionSettingsBody | null {
  const body: UpdateCommissionSettingsBody = {};
  for (const field of ['defaultRateBps', 'dueLimitPoisha', 'dueMaxDays'] as const) {
    if (next[field] !== saved[field]) body[field] = next[field];
  }
  return Object.keys(body).length > 0 ? body : null;
}
