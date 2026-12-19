'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ACCESS_BLOCK_EFFECT_LABELS,
  ACCESS_BLOCK_EFFECTS,
  ACCESS_BLOCK_KIND_LABELS,
  ACCESS_BLOCK_KINDS,
  ACCESS_BLOCK_REASON_LABELS,
  formatPhoneLocal,
  toBanglaDigits,
  type AccessBlock,
  type CreateAccessBlockBody,
} from '@/contracts';
import { ShieldCheck, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { Pagination } from '@/components/data-table/pagination';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { usePageSize, usePager } from '@/lib/pagination';

import type { AccessBlockFilter } from '../api';
import { useAccessBlocks, useCreateAccessBlock, useRemoveAccessBlock } from '../hooks';
import { BLOCK_DURATIONS, blockFormSchema, type BlockFormValues } from '../schemas';

const NO_FILTER: AccessBlockFilter = {};
const VALUE_PLACEHOLDER = { PHONE: '01XXXXXXXXX', DEVICE: 'ডিভাইস আইডি', IP: '203.0.113.5' };

/** Blocked and allowed phones, devices and IPs: the automatic ones and the admin's own. */
export function AccessBlockList() {
  const [filter, setFilter] = useState(NO_FILTER);
  const [pageSize, setPageSize] = usePageSize();
  const list = useAccessBlocks(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const rows = pager.rows;
  const filtered = Object.values(filter).some(Boolean);

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">ব্লক তালিকা</h2>
      <AddBlockCard />
      <div
        role="search"
        aria-label="ব্লক ছাঁকুন"
        className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <FormField id="block-kind-filter" label="কী">
          <Select
            id="block-kind-filter"
            value={filter.kind ?? ''}
            onChange={(event) =>
              setFilter({
                ...filter,
                kind: ACCESS_BLOCK_KINDS.find((value) => value === event.target.value),
              })
            }
          >
            <option value="">সব</option>
            {ACCESS_BLOCK_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {ACCESS_BLOCK_KIND_LABELS[kind]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="block-effect-filter" label="ধরন">
          <Select
            id="block-effect-filter"
            value={filter.effect ?? ''}
            onChange={(event) =>
              setFilter({
                ...filter,
                effect: ACCESS_BLOCK_EFFECTS.find((value) => value === event.target.value),
              })
            }
          >
            <option value="">সব</option>
            {ACCESS_BLOCK_EFFECTS.map((effect) => (
              <option key={effect} value={effect}>
                {ACCESS_BLOCK_EFFECT_LABELS[effect]}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      {filtered ? (
        <Button variant="outline" className="h-11 w-fit px-4" onClick={() => setFilter(NO_FILTER)}>
          <X aria-hidden />
          ফিল্টার মুছুন
        </Button>
      ) : null}

      {list.isPending ? (
        <ul aria-busy className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">ব্লক তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && rows.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={filtered ? 'এই ফিল্টারে কিছু পাওয়া যায়নি' : 'কেউ ব্লক হয়নি'}
          description={
            filtered
              ? 'ফিল্টার বদলে বা মুছে আবার দেখুন।'
              : 'সীমা পার হলে ডিভাইস বা IP নিজে থেকেই এখানে আসবে।'
          }
        />
      ) : (
        <>
          <ul className="grid gap-2 xl:grid-cols-2">
            {rows.map((row) => (
              <li key={row.id}>
                <BlockRow row={row} />
              </li>
            ))}
          </ul>
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </section>
  );
}

function shownValue(row: Pick<AccessBlock, 'kind' | 'value'>) {
  return row.kind === 'PHONE' ? formatPhoneLocal(row.value) : row.value;
}

function BlockRow({ row }: { row: AccessBlock }) {
  const remove = useRemoveAccessBlock();
  const [asking, setAsking] = useState(false);
  const allow = row.effect === 'ALLOW';
  return (
    <article className="flex h-full flex-col gap-3 rounded-xl bg-card shadow-soft p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant={allow ? 'secondary' : 'destructive'}>
            {ACCESS_BLOCK_EFFECT_LABELS[row.effect]}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {ACCESS_BLOCK_KIND_LABELS[row.kind]}
          </span>
          {!row.active ? <Badge variant="outline">মেয়াদ শেষ</Badge> : null}
        </p>
        <p className="font-medium break-all tabular-nums">{shownValue(row)}</p>
        <p className="text-sm text-muted-foreground">
          {ACCESS_BLOCK_REASON_LABELS[row.reason]}
          {row.createdBy ? ` · ${row.createdBy.name ?? 'অ্যাডমিন'}` : ''}
          {row.note ? ` · ${row.note}` : ''}
        </p>
        <p className="text-sm text-muted-foreground">
          {formatDateTime(row.createdAt)}
          {' · '}
          {row.expiresAt ? `${formatDateTime(row.expiresAt)} পর্যন্ত` : 'তুলে না দেওয়া পর্যন্ত'}
          {!allow ? ` · ${toBanglaDigits(row.hits)} বার আটকানো হয়েছে` : ''}
        </p>
      </div>
      {asking ? (
        <div className="flex flex-wrap gap-2 sm:flex-col">
          <Button
            variant="destructive"
            className="h-11 px-4"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(row.id, {
                onSuccess: () => toast.success(allow ? 'ছাড় তুলে দেওয়া হয়েছে' : 'ব্লক তোলা হয়েছে'),
                onError: (error) => toast.error(toApiError(error).message),
              })
            }
          >
            {remove.isPending ? 'তোলা হচ্ছে…' : 'হ্যাঁ, তুলে দিন'}
          </Button>
          <Button variant="outline" className="h-11 px-4" onClick={() => setAsking(false)}>
            না
          </Button>
        </div>
      ) : (
        <Button variant="outline" className="h-11 shrink-0 px-4" onClick={() => setAsking(true)}>
          <Trash2 aria-hidden />
          তুলে দিন
        </Button>
      )}
    </article>
  );
}

const EMPTY_BLOCK: BlockFormValues = {
  kind: 'PHONE',
  value: '',
  effect: 'BLOCK',
  hours: '',
  note: '',
};

/** Block a number, device or IP by hand, or let one past the limits (an office). */
function AddBlockCard() {
  const create = useCreateAccessBlock();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<BlockFormValues, unknown, CreateAccessBlockBody>({
    resolver: zodResolver(blockFormSchema),
    defaultValues: EMPTY_BLOCK,
  });
  const { errors } = form.formState;
  const kind = useWatch({ control: form.control, name: 'kind' });

  const submit = form.handleSubmit((body) => {
    setFormError(null);
    create.mutate(body, {
      onSuccess: () => {
        form.reset(EMPTY_BLOCK);
        toast.success(body.effect === 'ALLOW' ? 'ছাড় দেওয়া হয়েছে' : 'ব্লক করা হয়েছে');
      },
      onError: (problem) => setFormError(applyApiError(problem, ['value', 'note'], form.setError)),
    });
  });

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <div className="flex flex-col gap-1">
            <h3 className="font-semibold">নিজে ব্লক বা ছাড় দিন</h3>
            <p className="text-sm text-muted-foreground">
              &quot;ছাড়&quot; দিলে ঐ ডিভাইস বা IP-তে কোনো সীমা লাগে না, যেমন অফিসের ফোন।
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField id="block-effect" label="কী করবেন">
              <Select id="block-effect" className="h-11" {...form.register('effect')}>
                {ACCESS_BLOCK_EFFECTS.map((effect) => (
                  <option key={effect} value={effect}>
                    {ACCESS_BLOCK_EFFECT_LABELS[effect]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="block-kind" label="কী">
              <Select id="block-kind" className="h-11" {...form.register('kind')}>
                {ACCESS_BLOCK_KINDS.map((option) => (
                  <option key={option} value={option}>
                    {ACCESS_BLOCK_KIND_LABELS[option]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              id="block-value"
              label={ACCESS_BLOCK_KIND_LABELS[kind]}
              error={errors.value?.message}
            >
              <Input
                id="block-value"
                autoComplete="off"
                inputMode={kind === 'PHONE' ? 'tel' : 'text'}
                placeholder={VALUE_PLACEHOLDER[kind]}
                className="h-11"
                aria-invalid={Boolean(errors.value)}
                aria-describedby={describedBy('block-value', errors.value?.message)}
                {...form.register('value')}
              />
            </FormField>
            <FormField id="block-hours" label="কতক্ষণ">
              <Select id="block-hours" className="h-11" {...form.register('hours')}>
                {BLOCK_DURATIONS.map(({ value, label }) => (
                  <option key={label} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField id="block-note" label="নোট (ঐচ্ছিক)" error={errors.note?.message}>
            <Input
              id="block-note"
              autoComplete="off"
              className="h-11"
              aria-invalid={Boolean(errors.note)}
              aria-describedby={describedBy('block-note', errors.note?.message)}
              {...form.register('note')}
            />
          </FormField>
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={create.isPending}
          >
            {create.isPending ? 'জমা হচ্ছে…' : 'যোগ করুন'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
