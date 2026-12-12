'use client';

import { useState, type ReactNode } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

import { axisTicks } from '../chart';

/** With more bars than this, an axis label is wider than its column. */
const MAX_WIDE_BARS = 12;

export interface Bar {
  key: string;
  /** In full, for the tooltip and the table. */
  label: string;
  /** Under the bar; leave out where there is no room for every one. */
  axisLabel?: string;
  value: number;
}

/** Title, the one number that sums the chart up, the chart, and the same data as a table. */
export function ChartCard({
  title,
  total,
  bars,
  format,
  columns,
  className,
  children,
}: {
  title: string;
  total: string;
  bars: readonly Bar[];
  format: (value: number) => string;
  columns: readonly [string, string];
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={className}>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{total}</p>
        </div>
        {children}
        <details className="text-sm">
          <summary className="w-fit cursor-pointer py-2 font-medium text-primary">
            সংখ্যায় দেখুন
          </summary>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th scope="col" className="py-1.5 font-medium">
                    {columns[0]}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    {columns[1]}
                  </th>
                </tr>
              </thead>
              <tbody>
                {bars.map((bar) => (
                  <tr key={bar.key} className="border-b last:border-0">
                    <th scope="row" className="py-1.5 text-left font-normal">
                      {bar.label}
                    </th>
                    <td className="py-1.5 text-right">{format(bar.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

/** Upright bars over time. Pointing at (or tapping) a column names it and its value above. */
export function TimeBars({
  bars,
  format,
  unit,
}: {
  bars: readonly Bar[];
  format: (value: number) => string;
  unit?: number;
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const ticks = axisTicks(Math.max(0, ...bars.map((bar) => bar.value)), unit);
  const top = ticks.at(-1) ?? 1;
  const activeIndex = bars.findIndex((bar) => bar.key === activeKey);
  const active = bars[activeIndex];
  const middle = ((activeIndex + 0.5) / bars.length) * 100;

  // Hidden from screen readers: the table under the chart says the same.
  return (
    <div aria-hidden className="flex gap-2 text-xs text-muted-foreground">
      <div className="mt-9 flex h-44 flex-col-reverse justify-between">
        {ticks.map((tick) => (
          <span key={tick} className="flex h-0 items-center justify-end whitespace-nowrap">
            {format(tick)}
          </span>
        ))}
      </div>
      <div
        className="min-w-0 flex-1"
        onPointerLeave={(event) => {
          // A finger "leaves" as soon as it is lifted; keep what was tapped.
          if (event.pointerType === 'mouse') setActiveKey(null);
        }}
      >
        <div className="relative h-9">
          {active ? (
            <p
              className="absolute top-0 rounded-md bg-foreground px-2 py-1 whitespace-nowrap text-background"
              // Slides from its left edge to its right edge, so it never leaves the chart.
              style={{ left: `${middle}%`, transform: `translateX(-${middle}%)` }}
            >
              {active.label}: <span className="font-semibold">{format(active.value)}</span>
            </p>
          ) : null}
        </div>
        <div className="relative h-44">
          {ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 border-t border-border"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {bars.map((bar) => (
              <div
                key={bar.key}
                data-bar={bar.key}
                className={cn(
                  'flex h-full min-w-0 flex-1 items-end justify-center px-px',
                  bar.key === activeKey && 'bg-foreground/5',
                )}
                onPointerEnter={() => setActiveKey(bar.key)}
                onPointerDown={() => setActiveKey(bar.key)}
              >
                <div
                  className="w-full max-w-6 rounded-t-sm bg-primary"
                  style={{ height: `${(bar.value / top) * 100}%` }}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="flex h-6 items-end">
          {bars.map((bar, i) => (
            <span
              key={bar.key}
              className={cn(
                'flex min-w-0 flex-1 justify-center',
                // Narrow columns: the last label would stick out of the chart.
                bars.length > MAX_WIDE_BARS && i === bars.length - 1 && 'justify-end',
              )}
            >
              <span className="whitespace-nowrap">{bar.axisLabel}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Lying bars for named things, each with its value beside the name. */
export function NamedBars({
  bars,
  format,
}: {
  bars: readonly Bar[];
  format: (value: number) => string;
}) {
  const top = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <ul aria-hidden className="flex flex-col gap-3">
      {bars.map((bar) => (
        <li key={bar.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span>{bar.label}</span>
            <span className="font-semibold">{format(bar.value)}</span>
          </div>
          <div
            className="h-2.5 rounded-r-sm bg-primary"
            style={{ width: `${(bar.value / top) * 100}%` }}
          />
        </li>
      ))}
    </ul>
  );
}
