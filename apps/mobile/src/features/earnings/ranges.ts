/** The periods offered on "আয় ও পেমেন্ট হিসাব": always whole months in Asia/Dhaka. */
import { currentDhakaMonth, type EarningsQuery } from '@mistri/shared';

export const EARNINGS_PERIODS = [
  'THIS_MONTH',
  'LAST_MONTH',
  'SIX_MONTHS',
  'TWELVE_MONTHS',
] as const;
export type EarningsPeriod = (typeof EARNINGS_PERIODS)[number];

export const EARNINGS_PERIOD_LABELS: Record<EarningsPeriod, string> = {
  THIS_MONTH: 'এই মাস',
  LAST_MONTH: 'গত মাস',
  SIX_MONTHS: '৬ মাস',
  TWELVE_MONTHS: '১২ মাস',
};

/** First and last day of the Dhaka month `count` months before the one containing `now`. */
function monthsBack(now: Date, count: number): { from: string; to: string } {
  const [year, month] = currentDhakaMonth(now).from.split('-').map(Number) as [number, number];
  // The middle of the month, so the Dhaka offset can never move it to another month.
  return currentDhakaMonth(new Date(Date.UTC(year, month - 1 - count, 15)));
}

/** The dates to ask for. This month sends none: the server's clock decides, as on the dashboard. */
export function periodQuery(period: EarningsPeriod, now: Date): EarningsQuery {
  switch (period) {
    case 'THIS_MONTH':
      return {};
    case 'LAST_MONTH':
      return monthsBack(now, 1);
    case 'SIX_MONTHS':
      return { from: monthsBack(now, 5).from, to: currentDhakaMonth(now).to };
    case 'TWELVE_MONTHS':
      return { from: monthsBack(now, 11).from, to: currentDhakaMonth(now).to };
  }
}
