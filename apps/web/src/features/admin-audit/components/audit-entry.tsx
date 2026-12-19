'use client';

import {
  AUDIT_ENTITY_LABELS,
  auditActionLabel,
  ROLE_LABELS,
  type AuditEntity,
  type AuditLog,
} from '@/contracts';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { auditChanges, entityHref, entityIdLabel } from '../entries';

/** An older entry may name something the contract no longer has. */
const isKnown = (entity: string): entity is AuditEntity =>
  Object.hasOwn(AUDIT_ENTITY_LABELS, entity);
const entityLabel = (entity: string) => (isKnown(entity) ? AUDIT_ENTITY_LABELS[entity] : entity);

interface Props {
  log: AuditLog;
  onActor: (actor: { id: string; name: string }) => void;
  onRecord: (record: { entity: AuditEntity; entityId: string }) => void;
}

/** One line of the log; what changed opens below it. */
export function AuditEntry(props: Props) {
  const { log } = props;
  const [open, setOpen] = useState(false);
  const id = useId();
  const action = auditActionLabel(log.action);

  return (
    <article className="flex flex-col gap-3 rounded-xl bg-card shadow-soft p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="break-words">{action}</span>
            <Badge variant="secondary">{entityLabel(log.entity)}</Badge>
          </h2>
          <p className="text-sm break-words">
            {log.actor ? (
              <>
                {nameOf(log.actor)}
                <span className="text-muted-foreground"> · {ROLE_LABELS[log.actor.role]}</span>
              </>
            ) : (
              'সিস্টেম'
            )}
          </p>
          <time dateTime={log.createdAt} className="text-sm text-muted-foreground">
            {formatDateTime(log.createdAt)}
          </time>
        </div>
        <Button
          variant="outline"
          className="h-11 shrink-0 px-3"
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${action}: বিস্তারিত`}
          onClick={() => setOpen(!open)}
        >
          বিস্তারিত
          <ChevronDown aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
        </Button>
      </div>
      <div id={id} hidden={!open}>
        {open ? <Details {...props} /> : null}
      </div>
    </article>
  );
}

const nameOf = (actor: { name: string | null }) => actor.name ?? 'নাম দেওয়া নেই';

function Details({ log, onActor, onRecord }: Props) {
  const changes = auditChanges(log);
  const href = entityHref(log);
  const { actor, entity, entityId } = log;
  return (
    <div className="flex flex-col gap-4 border-t pt-3 text-sm">
      {changes.length === 0 ? (
        <p className="text-muted-foreground">এই কাজে কোনো তথ্য বদলায়নি।</p>
      ) : (
        <dl className="flex flex-col gap-2">
          {changes.map(({ key, label, before, after }) => (
            <div key={key} className="grid gap-x-3 sm:grid-cols-[12rem_1fr]">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 wrap-anywhere">
                {before !== undefined && after !== undefined ? (
                  <>
                    <span className="sr-only">আগে </span>
                    {before}
                    <span aria-hidden> → </span>
                    <span className="sr-only">, পরে </span>
                    <span className="font-semibold">{after}</span>
                  </>
                ) : (
                  (after ?? `${before} (আগের তথ্য)`)
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <dl className="flex flex-col gap-1 text-muted-foreground">
        <Fact label={entityLabel(entity)}>
          {href ? (
            <Link href={href} className="text-primary underline underline-offset-4">
              পাতাটা খুলুন
            </Link>
          ) : (
            entityIdLabel(log)
          )}
        </Fact>
        <Fact label="IP ঠিকানা">{log.ip ?? 'জানা নেই'}</Fact>
        <Fact label="ব্রাউজার বা অ্যাপ">{log.userAgent ?? 'জানা নেই'}</Fact>
      </dl>
      <div className="flex flex-wrap gap-2">
        {actor ? (
          <Button
            variant="outline"
            className="h-11 px-4"
            onClick={() => onActor({ id: actor.id, name: nameOf(actor) })}
          >
            এই ব্যক্তির সব কাজ
          </Button>
        ) : null}
        {isKnown(entity) ? (
          <Button
            variant="outline"
            className="h-11 px-4"
            onClick={() => onRecord({ entity, entityId })}
          >
            এটার পুরো ইতিহাস
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-1.5">
      <dt>{label}:</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}
