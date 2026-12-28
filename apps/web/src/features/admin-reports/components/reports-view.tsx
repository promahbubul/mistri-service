'use client';

import { REPORT_COLUMNS, REPORT_TYPE_LABELS, REPORT_TYPES, type ReportType } from '@/contracts';
import {
  CalendarCheck,
  ChartColumn,
  Download,
  HandCoins,
  Store,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { useDownloadReport } from '../hooks';
import {
  checkRange,
  periodRange,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  type DateRange,
} from '../ranges';

/** `covers` follows REPORT_DATE_FIELDS: which rows the dates pick. */
const REPORTS: Record<ReportType, { icon: LucideIcon; covers: string }> = {
  bookings: { icon: CalendarCheck, covers: 'এই সময়ে যেসব বুকিং হয়েছে' },
  commissions: { icon: HandCoins, covers: 'এই সময়ে যেসব কমিশন হিসাবে উঠেছে' },
  workers: { icon: Wrench, covers: 'এই সময়ে যেসব মিস্ত্রী অনুমোদন পেয়েছেন' },
  earnings: { icon: ChartColumn, covers: 'এই সময়ে নিশ্চিত হওয়া কাজের হিসাব, প্রতি মাসে এক সারি' },
  'store-sales': {
    icon: Store,
    covers: 'এই সময়ে ডেলিভারি হওয়া অর্ডারের পণ্য, প্রতি পণ্য ও দোকানে এক সারি',
  },
};

/** The admin's "রিপোর্ট": choose a report and its dates, then save it as an Excel file. */
export function ReportsView() {
  const [now] = useState(() => new Date());
  const [type, setType] = useState<ReportType>('bookings');
  const [range, setRange] = useState<DateRange>(() => periodRange('THIS_MONTH', now));
  const download = useDownloadReport();
  const { query, errors } = checkRange(range);

  const changeRange = (next: DateRange) => {
    setRange(next);
    download.reset();
  };
  const dateField = (name: keyof DateRange, label: string) => {
    const id = `report-${name}`;
    return (
      <FormField id={id} label={label} error={errors[name]}>
        <DatePicker
          id={id}
          clearable={false}
          disabled={download.isPending}
          aria-invalid={Boolean(errors[name])}
          aria-describedby={describedBy(id, errors[name])}
          value={range[name]}
          onChange={(next) => changeRange({ ...range, [name]: next })}
        />
      </FormField>
    );
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <section aria-labelledby="report-type" className="flex flex-col gap-3">
        <h2 id="report-type" className="text-lg font-semibold">
          কোন রিপোর্ট
        </h2>
        <div
          role="group"
          aria-labelledby="report-type"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        >
          {REPORT_TYPES.map((value) => {
            const { icon: Icon, covers } = REPORTS[value];
            return (
              <button
                key={value}
                type="button"
                aria-pressed={type === value}
                disabled={download.isPending}
                onClick={() => {
                  setType(value);
                  download.reset();
                }}
                className={cn(
                  'flex items-center gap-3 rounded-xl bg-card shadow-soft p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60',
                  type === value ? 'border-primary ring-1 ring-primary' : 'hover:border-primary',
                )}
              >
                <span
                  className={cn(
                    'flex size-11 shrink-0 items-center justify-center rounded-lg',
                    type === value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-primary/10 text-primary',
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{REPORT_TYPE_LABELS[value]}</span>
                  <span className="text-sm text-muted-foreground">{covers}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="report-range" className="flex flex-col gap-3">
        <h2 id="report-range" className="text-lg font-semibold">
          কোন সময়ের
        </h2>
        <div role="group" aria-labelledby="report-range" className="flex flex-wrap gap-2">
          {REPORT_PERIODS.map((period) => {
            const dates = periodRange(period, now);
            return (
              <Chip
                key={period}
                selected={range.from === dates.from && range.to === dates.to}
                disabled={download.isPending}
                onClick={() => changeRange(dates)}
              >
                {REPORT_PERIOD_LABELS[period]}
              </Chip>
            );
          })}
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {dateField('from', 'শুরুর তারিখ')}
          {dateField('to', 'শেষের তারিখ')}
        </div>
      </section>

      <section aria-labelledby="report-file" className="flex flex-col gap-3">
        <h2 id="report-file" className="text-lg font-semibold">
          ফাইলে যা থাকবে
        </h2>
        <ul className="flex flex-wrap gap-1.5">
          {REPORT_COLUMNS[type].map(({ key, header }) => (
            <li key={key} className="rounded-md border bg-card px-2 py-1 text-sm">
              {header}
            </li>
          ))}
        </ul>
        {type === 'workers' ? (
          <p className="text-sm text-muted-foreground">
            এই ফাইলে মিস্ত্রীদের ফোন নম্বর থাকে। সাবধানে রাখুন, বাইরের কাউকে পাঠাবেন না।
          </p>
        ) : null}
        <FormError message={download.isError ? toApiError(download.error).message : null} />
        <Button
          className="h-11 w-full px-5 sm:w-fit"
          disabled={!query || download.isPending}
          onClick={() => {
            if (!query) return;
            download.mutate(
              { type, query },
              { onSuccess: () => toast.success(`${REPORT_TYPE_LABELS[type]} রিপোর্ট নামানো হয়েছে`) },
            );
          }}
        >
          <Download aria-hidden />
          {download.isPending ? 'তৈরি হচ্ছে…' : 'Excel নামান'}
        </Button>
      </section>
    </div>
  );
}
