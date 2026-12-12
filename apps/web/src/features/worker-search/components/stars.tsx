import { Star } from 'lucide-react';

/** Five stars, filled up to the rounded rating. Read out as "৪.৮ তারা". */
export function Stars({ rating }: { rating: number }) {
  const filled = Math.round(rating);
  return (
    <span className="flex gap-px" role="img" aria-label={`৫-এর মধ্যে ${rating.toFixed(1)} তারা`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={n <= filled ? 'size-3.5 fill-action text-action' : 'size-3.5 text-action'}
          aria-hidden
        />
      ))}
    </span>
  );
}
