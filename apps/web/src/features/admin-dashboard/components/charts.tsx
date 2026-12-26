'use client';

import type { ReactNode } from 'react';
import { Bar as ChartBar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';

import { Card, CardContent } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';

import { axisTicks } from '../chart';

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

/** Every chart draws one series, in the brand green. */
const config = { value: { label: '', color: 'var(--chart-1)' } } satisfies ChartConfig;

/** Tooltip: the bar's full name, then its formatted value. */
function BarTooltip({ format }: { format: (value: number) => string }) {
  return (
    <ChartTooltip
      cursor={{ fill: 'var(--muted)' }}
      content={
        <ChartTooltipContent
          hideIndicator
          labelFormatter={(_, payload) => (payload[0]?.payload as Bar | undefined)?.label}
          formatter={(value) => <span className="font-semibold">{format(Number(value))}</span>}
        />
      }
    />
  );
}

/** Upright bars over time. Pointing at (or tapping) a column names it and its value. */
export function TimeBars({
  bars,
  format,
  unit,
}: {
  bars: readonly Bar[];
  format: (value: number) => string;
  unit?: number;
}) {
  const ticks = axisTicks(Math.max(0, ...bars.map((bar) => bar.value)), unit);
  const axisLabels = new Map(bars.map((bar) => [bar.key, bar.axisLabel ?? '']));

  // Hidden from screen readers: the table under the chart says the same.
  return (
    <ChartContainer aria-hidden config={config} className="aspect-auto h-56 w-full">
      <BarChart accessibilityLayer={false} data={[...bars]} margin={{ top: 8, left: 0, right: 20 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="key"
          interval={0}
          tickLine={false}
          axisLine={false}
          tickFormatter={(key: string) => axisLabels.get(key) ?? ''}
        />
        <YAxis
          ticks={ticks}
          domain={[0, ticks.at(-1) ?? 1]}
          tickFormatter={format}
          tickLine={false}
          axisLine={false}
          width="auto"
        />
        <BarTooltip format={format} />
        <ChartBar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  );
}

/** Height of one lying bar's row. */
const NAMED_ROW_HEIGHT = 40;

/** Lying bars for named things, each with its value at the end of the bar. */
export function NamedBars({
  bars,
  format,
}: {
  bars: readonly Bar[];
  format: (value: number) => string;
}) {
  return (
    <ChartContainer
      aria-hidden
      config={config}
      className="aspect-auto w-full"
      style={{ height: bars.length * NAMED_ROW_HEIGHT }}
    >
      <BarChart
        accessibilityLayer={false}
        data={[...bars]}
        layout="vertical"
        margin={{ left: 0, right: 48 }}
      >
        <XAxis type="number" dataKey="value" hide />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width="auto"
          className="text-sm"
        />
        <BarTooltip format={format} />
        <ChartBar dataKey="value" fill="var(--color-value)" radius={[0, 4, 4, 0]} maxBarSize={20}>
          <LabelList
            dataKey="value"
            position="right"
            className="fill-foreground font-semibold"
            formatter={(value) => format(Number(value))}
          />
        </ChartBar>
      </BarChart>
    </ChartContainer>
  );
}
