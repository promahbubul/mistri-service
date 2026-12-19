'use client';

import { DatePicker } from '@/components/ui/date-picker';

/** Days in Dhaka, "2026-12-12", both included; empty for no limit. */
export interface DayRange {
  from: string;
  to: string;
}

export const ANY_DAY: DayRange = { from: '', to: '' };

/** Two date boxes in a filter bar. The later one wins: the other day moves with it. */
export function DateRangeFilter({
  id,
  value,
  onChange,
}: {
  id: string;
  value: DayRange;
  onChange: (value: DayRange) => void;
}) {
  return (
    <>
      <DatePicker
        id={`${id}-from`}
        aria-label="শুরুর তারিখ"
        className="w-full sm:w-48"
        placeholder="শুরু: যেকোনো দিন"
        value={value.from}
        onChange={(from) => onChange({ from, to: value.to && value.to < from ? from : value.to })}
      />
      <DatePicker
        id={`${id}-to`}
        aria-label="শেষের তারিখ"
        className="w-full sm:w-48"
        placeholder="শেষ: যেকোনো দিন"
        value={value.to}
        onChange={(to) => onChange({ from: to && value.from > to ? to : value.from, to })}
      />
    </>
  );
}
