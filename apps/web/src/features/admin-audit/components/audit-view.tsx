'use client';

import { AUDIT_ACTION_LABELS, AUDIT_ENTITIES, AUDIT_ENTITY_LABELS } from '@mistri/shared';
import { History, X } from 'lucide-react';
import { useState, type ComponentProps } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toApiError } from '@/lib/api-error';

import type { AuditFilter } from '../api';
import { actionsOf, entityIdLabel } from '../entries';
import { useAuditLogs } from '../hooks';

import { AuditEntry } from './audit-entry';

const NO_FILTER: AuditFilter = { from: '', to: '' };

/** The admin's "অডিট লগ": who changed what, newest first. */
export function AuditView() {
  const [filter, setFilter] = useState(NO_FILTER);
  // The api knows people only by id; the name comes from the entry that was clicked.
  const [actorName, setActorName] = useState('');
  const rangeError =
    filter.from && filter.to && filter.from > filter.to ? 'শেষের তারিখ শুরুর পরে হতে হবে' : undefined;
  const list = useAuditLogs(filter, !rangeError);
  const logs = list.data?.pages.flatMap((page) => page.data) ?? [];
  const filtered = Object.values(filter).some(Boolean);

  /** From a button far down the list: the answer starts at the top. */
  const showOnly = (next: Partial<AuditFilter>) => {
    setFilter({ ...NO_FILTER, ...next });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <div
        role="search"
        aria-label="অডিট লগ ছাঁকুন"
        className="grid grid-cols-2 items-start gap-3 lg:grid-cols-4"
      >
        <FormField id="audit-entity" label="কিসের ওপর">
          <Select
            id="audit-entity"
            value={filter.entity ?? ''}
            onChange={(event) => {
              const entity = AUDIT_ENTITIES.find((value) => value === event.target.value);
              setFilter({
                ...filter,
                entity,
                entityId: undefined,
                action: actionsOf(entity).find((action) => action === filter.action),
              });
            }}
          >
            <option value="">সব কিছু</option>
            {AUDIT_ENTITIES.map((entity) => (
              <option key={entity} value={entity}>
                {AUDIT_ENTITY_LABELS[entity]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="audit-action" label="কোন কাজ">
          <Select
            id="audit-action"
            value={filter.action ?? ''}
            onChange={(event) => setFilter({ ...filter, action: event.target.value || undefined })}
          >
            <option value="">সব কাজ</option>
            {actionsOf(filter.entity).map((action) => (
              <option key={action} value={action}>
                {AUDIT_ACTION_LABELS[action]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="audit-from" label="শুরুর তারিখ">
          <Input
            id="audit-from"
            type="date"
            className="h-11"
            value={filter.from}
            onChange={(event) => setFilter({ ...filter, from: event.target.value })}
          />
        </FormField>
        <FormField id="audit-to" label="শেষের তারিখ" error={rangeError}>
          <Input
            id="audit-to"
            type="date"
            className="h-11"
            aria-invalid={Boolean(rangeError)}
            aria-describedby={describedBy('audit-to', rangeError)}
            value={filter.to}
            onChange={(event) => setFilter({ ...filter, to: event.target.value })}
          />
        </FormField>
      </div>
      {filtered ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {filter.actorId ? (
            <p>
              শুধু <span className="font-medium">{actorName}</span>-এর কাজ
            </p>
          ) : null}
          {filter.entity && filter.entityId ? (
            <p className="wrap-anywhere">
              শুধু এই {AUDIT_ENTITY_LABELS[filter.entity]}:{' '}
              <span className="font-medium">
                {entityIdLabel({ entity: filter.entity, entityId: filter.entityId })}
              </span>
            </p>
          ) : null}
          <Button variant="outline" className="h-11 px-4" onClick={() => setFilter(NO_FILTER)}>
            <X aria-hidden />
            ফিল্টার মুছুন
          </Button>
        </div>
      ) : null}

      {rangeError ? null : list.isPending ? (
        <ul aria-busy className="flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">অডিট লগ আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && logs.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title={filtered ? 'এই ফিল্টারে কিছু পাওয়া যায়নি' : 'এখনো কিছু লেখা হয়নি'}
          description={filtered ? 'ফিল্টার বদলে বা মুছে আবার দেখুন।' : undefined}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {logs.map((log) => (
              <li key={log.id}>
                <AuditEntry
                  log={log}
                  onActor={({ id, name }) => {
                    setActorName(name);
                    showOnly({ actorId: id });
                  }}
                  onRecord={showOnly}
                />
              </li>
            ))}
          </ul>
          {list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : list.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 self-center px-6"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও দেখুন'}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

function Select(props: ComponentProps<'select'>) {
  return (
    <select
      className="h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      {...props}
    />
  );
}
