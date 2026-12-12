/** The dates of a report: whole days in Asia/Dhaka, both ends included. */
import {
  currentDhakaMonth,
  dhakaDayRangeToUtc,
  reportQuerySchema,
  toBanglaDigits,
  type ReportQuery,
} from '@mistri/shared';

export interface DateRange {
  from: string;
  to: string;
}

export const REPORT_PERIODS = ['THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  THIS_MONTH: 'এই মাস',
  LAST_MONTH: 'গত মাস',
  THIS_YEAR: 'এই বছর',
};

export function periodRange(period: ReportPeriod, now: Date): DateRange {
  const month = currentDhakaMonth(now);
  switch (period) {
    case 'THIS_MONTH':
      return month;
    case 'LAST_MONTH': {
      const { start } = dhakaDayRangeToUtc(month.from, month.from);
      return currentDhakaMonth(new Date(start.getTime() - 1));
    }
    case 'THIS_YEAR':
      // Not to December: the monthly report has a row for every month asked for.
      return { from: `${month.from.slice(0, 4)}-01-01`, to: month.to };
  }
}

/** The query to send, or what is wrong with each date. */
export function checkRange(range: DateRange): {
  query?: ReportQuery;
  errors: Partial<Record<keyof DateRange, string>>;
} {
  // A date field is empty until the whole date is typed.
  if (!range.from || !range.to) {
    return {
      errors: {
        ...(!range.from && { from: 'শুরুর তারিখ দিন' }),
        ...(!range.to && { to: 'শেষের তারিখ দিন' }),
      },
    };
  }
  const parsed = reportQuerySchema.safeParse(range);
  if (parsed.success) return { query: parsed.data, errors: {} };
  const messageOf = (field: keyof DateRange) => {
    const issue = parsed.error.issues.find(({ path }) => path[0] === field);
    return issue && toBanglaDigits(issue.message);
  };
  return { errors: { from: messageOf('from'), to: messageOf('to') } };
}
