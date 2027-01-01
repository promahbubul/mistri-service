import { BANGLADESH_MAP } from '../bangladesh-map-data';

const { width, height, path, fulbaria } = BANGLADESH_MAP;

/** Bangladesh with Fulbaria marked: where the service starts. */
export function BangladeshMap() {
  return (
    <svg
      viewBox={`-10 -10 ${width + 20} ${height + 20}`}
      role="img"
      aria-labelledby="bd-map-title"
      className="mx-auto h-auto w-full max-w-xs"
    >
      <title id="bd-map-title">বাংলাদেশের মানচিত্রে ফুলবাড়ীয়া, ময়মনসিংহ চিহ্নিত</title>
      <path
        d={path}
        className="fill-primary/15 stroke-primary"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <circle
        cx={fulbaria.x}
        cy={fulbaria.y}
        r={14}
        className="fill-action/25 motion-safe:animate-pulse"
      />
      <circle
        cx={fulbaria.x}
        cy={fulbaria.y}
        r={6}
        className="fill-action stroke-card"
        strokeWidth={2}
      />
      <text
        x={fulbaria.x + 14}
        y={fulbaria.y - 10}
        className="fill-foreground text-[15px] font-semibold"
      >
        ফুলবাড়ীয়া
      </text>
    </svg>
  );
}
