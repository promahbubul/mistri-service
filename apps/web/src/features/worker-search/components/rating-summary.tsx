import { toBanglaDigits, type RatingBreakdown } from '@mistri/shared';

import { Stars } from './stars';

const STARS = ['5', '4', '3', '2', '1'] as const;

/** Average on the left, one bar per star on the right. */
export function RatingSummary({
  avgRating,
  ratingCount,
  breakdown,
}: {
  avgRating: number;
  ratingCount: number;
  breakdown: RatingBreakdown;
}) {
  return (
    <div className="flex items-center gap-6">
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-3xl font-bold">{toBanglaDigits(avgRating.toFixed(1))}</span>
        <Stars rating={avgRating} />
        <span className="text-xs text-muted-foreground">{toBanglaDigits(ratingCount)}টি রেটিং</span>
      </div>
      <ul className="flex flex-1 flex-col gap-1">
        {STARS.map((star) => {
          const share = ratingCount > 0 ? breakdown[star] / ratingCount : 0;
          return (
            <li key={star} className="flex items-center gap-2 text-xs">
              <span className="w-3">{toBanglaDigits(star)}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-action"
                  style={{ width: `${Math.round(share * 100)}%` }}
                />
              </span>
              <span className="sr-only">
                {star} তারা: {breakdown[star]}টি
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
