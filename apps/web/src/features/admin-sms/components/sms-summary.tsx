'use client';

import {
  formatTaka,
  SMS_PROVIDER_LABELS,
  toBanglaDigits,
  type SmsPeriodStats,
  type SmsSummary,
} from '@/contracts';
import { AlertTriangle, ExternalLink, RefreshCw, Wallet } from 'lucide-react';

import { ErrorState } from '@/components/feedback/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toApiError } from '@/lib/api-error';

import { useSmsSummary } from '../hooks';

const PERIODS = [
  ['today', 'আজ'],
  ['last7Days', 'গত ৭ দিন'],
  ['last30Days', 'গত ৩০ দিন'],
] as const;

/** Balance, on or off, and what the SMS cost: the top of the admin's SMS page. */
export function SmsSummaryCard() {
  const summary = useSmsSummary();
  if (summary.data) {
    return (
      <Summary
        summary={summary.data}
        onRefresh={() => void summary.refetch()}
        refreshing={summary.isRefetching}
      />
    );
  }
  if (summary.isError) {
    return (
      <ErrorState
        message={toApiError(summary.error).message}
        onRetry={() => void summary.refetch()}
        retrying={summary.isRefetching}
      />
    );
  }
  return (
    <div aria-busy className="h-64 animate-pulse rounded-xl bg-muted">
      <span className="sr-only">SMS-এর হিসাব আনা হচ্ছে…</span>
    </div>
  );
}

function Summary({
  summary,
  onRefresh,
  refreshing,
}: {
  summary: SmsSummary;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Wallet aria-hidden className="size-4" />
              BulkSMSBD ব্যালেন্স
            </p>
            <p
              className={`font-heading text-3xl font-bold ${summary.lowBalance ? 'text-destructive' : ''}`}
            >
              {summary.balance !== null ? formatTaka(summary.balance) : '—'}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant={summary.enabled ? 'default' : 'destructive'}>
                {summary.enabled ? 'SMS চালু' : 'SMS বন্ধ'}
              </Badge>
              <span className="text-muted-foreground">
                {SMS_PROVIDER_LABELS[summary.provider]}
                {summary.senderId ? ` · Sender ID ${summary.senderId}` : ''}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-11"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="ব্যালেন্স আবার দেখুন"
            >
              <RefreshCw aria-hidden className={refreshing ? 'animate-spin' : undefined} />
              {refreshing ? 'দেখা হচ্ছে…' : 'আবার দেখুন'}
            </Button>
            <Button asChild className="h-11">
              <a href={summary.rechargeUrl} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden />
                রিচার্জ করুন
              </a>
            </Button>
          </div>
        </div>

        {!summary.enabled ? (
          <Notice>
            SMS বন্ধ, তাই সবার জন্য ডিফল্ট OTP চলছে। লাইভে চালানোর আগে নিচের সেটিংসে BulkSMSBD চালু করুন।
          </Notice>
        ) : summary.balanceError ? (
          <Notice>
            BulkSMSBD থেকে ব্যালেন্স আনা যায়নি। API key ঠিক আছে কিনা, আর সার্ভারের IP তাদের whitelist-এ
            আছে কিনা দেখুন।
          </Notice>
        ) : summary.lowBalance ? (
          <Notice>
            ব্যালেন্স {formatTaka(summary.lowBalanceAt)}-এর কম। শেষ হলে OTP যাবে না, এখনই রিচার্জ করুন।
          </Notice>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          {PERIODS.map(([key, label]) => (
            <Period key={key} label={label} stats={summary[key]} />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          প্রতি SMS {formatTaka(summary.costPerSms)} ধরে হিসাব। রিচার্জ শুধু BulkSMSBD-র সাইটে করা যায়।
        </p>
      </CardContent>
    </Card>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
    >
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function Period({ label, stats }: { label: string; stats: SmsPeriodStats }) {
  const rows = [
    ['পাঠানো', toBanglaDigits(stats.sent)],
    ['ব্যর্থ', toBanglaDigits(stats.failed)],
    ['OTP মিলেছে', toBanglaDigits(stats.verified)],
    ['খরচ', formatTaka(stats.cost)],
  ] as const;
  return (
    <section className="rounded-lg bg-muted p-3">
      <h3 className="mb-2 font-semibold">{label}</h3>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
