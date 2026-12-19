'use client';

import {
  bdPhoneSchema,
  formatTaka,
  maskPhone,
  SMS_PURPOSE_LABELS,
  SMS_PURPOSES,
  SMS_STATUS_LABELS,
  SMS_STATUSES,
  toBanglaDigits,
  type SmsLog,
} from '@/contracts';
import { MessageSquareText, X } from 'lucide-react';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { describedBy, FormField } from '@/components/form/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { usePageSize, usePager } from '@/lib/pagination';

import type { SmsLogFilter } from '../api';
import { useSmsLogs } from '../hooks';

const NO_FILTER: SmsLogFilter = {};

/** Every SMS, newest first. The text is never kept: only who, why and whether it went. */
export function SmsLogList() {
  const [filter, setFilter] = useState(NO_FILTER);
  const [phoneText, setPhoneText] = useState('');
  const [phoneError, setPhoneError] = useState<string>();
  const [pageSize, setPageSize] = usePageSize();
  const list = useSmsLogs(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const logs = pager.rows;
  const filtered = Object.values(filter).some(Boolean);

  const applyPhone = () => {
    if (!phoneText.trim()) {
      setPhoneError(undefined);
      setFilter({ ...filter, phone: undefined });
      return;
    }
    const phone = bdPhoneSchema.safeParse(phoneText);
    setPhoneError(phone.success ? undefined : phone.error.issues[0]?.message);
    if (phone.success) setFilter({ ...filter, phone: phone.data });
  };

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">SMS-এর তালিকা</h2>
      <div
        role="search"
        aria-label="SMS ছাঁকুন"
        className="grid grid-cols-1 items-start gap-3 sm:grid-cols-3"
      >
        <FormField id="sms-status" label="অবস্থা">
          <Select
            id="sms-status"
            value={filter.status ?? ''}
            onChange={(event) =>
              setFilter({
                ...filter,
                status: SMS_STATUSES.find((value) => value === event.target.value),
              })
            }
          >
            <option value="">সব</option>
            {SMS_STATUSES.map((status) => (
              <option key={status} value={status}>
                {SMS_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="sms-purpose" label="কারণ">
          <Select
            id="sms-purpose"
            value={filter.purpose ?? ''}
            onChange={(event) =>
              setFilter({
                ...filter,
                purpose: SMS_PURPOSES.find((value) => value === event.target.value),
              })
            }
          >
            <option value="">সব</option>
            {SMS_PURPOSES.map((purpose) => (
              <option key={purpose} value={purpose}>
                {SMS_PURPOSE_LABELS[purpose]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="sms-phone" label="পুরো নম্বর দিয়ে খুঁজুন" error={phoneError}>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              applyPhone();
            }}
          >
            <Input
              id="sms-phone"
              type="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              value={phoneText}
              aria-invalid={Boolean(phoneError)}
              aria-describedby={describedBy('sms-phone', phoneError)}
              onChange={(event) => setPhoneText(event.target.value)}
            />
            <Button type="submit" variant="outline" className="h-9">
              খুঁজুন
            </Button>
          </form>
        </FormField>
      </div>
      {filtered ? (
        <Button
          variant="outline"
          className="h-11 w-fit px-4"
          onClick={() => {
            setFilter(NO_FILTER);
            setPhoneText('');
            setPhoneError(undefined);
          }}
        >
          <X aria-hidden />
          ফিল্টার মুছুন
        </Button>
      ) : null}

      {list.isPending ? (
        <ul aria-busy className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">SMS-এর তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && logs.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title={filtered ? 'এই ফিল্টারে কিছু পাওয়া যায়নি' : 'এখনো কোনো SMS যায়নি'}
          description={filtered ? 'ফিল্টার বদলে বা মুছে আবার দেখুন।' : undefined}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {logs.map((log) => (
              <li key={log.id}>
                <SmsLogRow log={log} />
              </li>
            ))}
          </ul>
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </section>
  );
}

function SmsLogRow({ log }: { log: SmsLog }) {
  const sent = log.status === 'SENT';
  return (
    <article className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-card shadow-soft p-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-medium tabular-nums" title="পুরো নম্বর দিয়ে খুঁজতে পারবেন">
            {maskPhone(log.phone)}
          </span>
          <Badge variant={sent ? 'secondary' : 'destructive'}>
            {SMS_STATUS_LABELS[log.status]}
          </Badge>
          {log.verifiedAt ? <Badge variant="outline">OTP মিলেছে</Badge> : null}
        </p>
        <p className="text-sm text-muted-foreground">
          {SMS_PURPOSE_LABELS[log.purpose]}
          {log.sentBy ? ` · ${log.sentBy.name ?? 'অ্যাডমিন'}` : ''}
          {!sent
            ? ` · কোড ${log.providerCode === null ? 'নেই' : toBanglaDigits(log.providerCode)}`
            : ''}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1 text-sm">
        <span className="font-medium">{formatTaka(log.cost)}</span>
        <time className="text-muted-foreground" dateTime={log.createdAt}>
          {formatDateTime(log.createdAt)}
        </time>
      </div>
    </article>
  );
}
