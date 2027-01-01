'use client';

import {
  CONTACT_MESSAGE_STATUSES,
  CONTACT_MESSAGE_STATUS_LABELS,
  CONTACT_TOPICS,
  CONTACT_TOPIC_LABELS,
  type ContactMessage,
  type ContactMessageStatus,
  type ContactTopic,
} from '@/contracts';
import { Inbox } from 'lucide-react';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { usePageSize, usePager } from '@/lib/pagination';

import { useAdminContactMessages } from '../hooks';

import { contactMessageColumns } from './contact-message-columns';
import { ContactStatusBadge, Sender, StatusActions } from './contact-message-parts';

/** "যোগাযোগের বার্তা": opens on the new ones. */
export function AdminContactMessagesView() {
  const [status, setStatus] = useState<ContactMessageStatus | undefined>('NEW');
  const [topic, setTopic] = useState<ContactTopic | undefined>();
  const [pageSize, setPageSize] = usePageSize();
  const filter = { status, topic };
  const list = useAdminContactMessages(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const messages = pager.rows;

  return (
    <div className="flex w-full flex-col gap-4">
      <StatusTabs
        label="কোন বার্তা দেখবেন"
        value={status}
        options={CONTACT_MESSAGE_STATUSES.map(
          (value) => [value, CONTACT_MESSAGE_STATUS_LABELS[value]] as const,
        )}
        onChange={setStatus}
      />
      <FilterBar onClear={topic ? () => setTopic(undefined) : undefined}>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">বিষয়</span>
          <select
            className="h-10 rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={topic ?? ''}
            onChange={(event) => setTopic((event.target.value || undefined) as ContactTopic)}
          >
            <option value="">সব বিষয়</option>
            {CONTACT_TOPICS.map((value) => (
              <option key={value} value={value}>
                {CONTACT_TOPIC_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </FilterBar>

      {list.isPending ? (
        <DataTableSkeleton />
      ) : list.isError && messages.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : messages.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={status === 'NEW' && !topic ? 'নতুন কোনো বার্তা নেই' : 'এই তালিকায় কোনো বার্তা নেই'}
        />
      ) : (
        <>
          <DataTable
            label="যোগাযোগের বার্তা"
            columns={contactMessageColumns}
            data={messages}
            getRowId={(message) => message.id}
            renderCard={(message) => <MessageCard message={message} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One message as a card, for phones. */
function MessageCard({ message }: { message: ContactMessage }) {
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <Sender message={message} />
        <ContactStatusBadge status={message.status} />
      </div>
      <p className="text-sm font-medium text-primary">{CONTACT_TOPIC_LABELS[message.topic]}</p>
      <p className="whitespace-pre-wrap">{message.message}</p>
      <p className="text-sm text-muted-foreground">
        {message.area} · {formatDateTime(message.createdAt)}
      </p>
      {message.handledBy && message.handledAt ? (
        <p className="text-sm text-muted-foreground">
          সমাধান করেছেন {message.handledBy.name ?? 'একজন স্টাফ'}, {formatDateTime(message.handledAt)}
        </p>
      ) : null}
      <StatusActions message={message} />
    </article>
  );
}
