import { formatTaka, toBanglaDigits } from '@/contracts';

/** "৪.৮" or "নতুন" when nobody has rated yet. */
export function ratingText(avgRating: number, ratingCount: number): string {
  return ratingCount === 0 ? 'নতুন' : toBanglaDigits(avgRating.toFixed(1));
}

export const jobsText = (totalJobs: number) => `${toBanglaDigits(totalJobs)}টি কাজ`;

export const experienceText = (years: number) =>
  years === 0 ? 'নতুন মিস্ত্রী' : `${toBanglaDigits(years)} বছরের অভিজ্ঞতা`;

/** "৳১,২০০/দিন", or null when the worker has not set a rate. */
export const dailyRateText = (poisha: number | null) =>
  poisha === null ? null : `${formatTaka(poisha)}/দিন`;

/** An engineer's fee per consultation, or "আলোচনা সাপেক্ষে". */
export const consultationFeeText = (poisha: number | null) =>
  poisha === null ? 'আলোচনা সাপেক্ষে' : formatTaka(poisha);
