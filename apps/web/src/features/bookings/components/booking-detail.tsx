'use client';

import {
  BOOKING_ACTION_LABELS,
  BOOKING_MEDIA_KINDS,
  BOOKING_MEDIA_KIND_LABELS,
  BOOKING_STATUS_LABELS,
  ROLE_LABELS,
  formatPhoneLocal,
  formatTaka,
  type Booking,
  type BookingAction,
  type BookingStatus,
  type Role,
} from '@mistri/shared';
import { ArrowLeft, CalendarX2, Phone } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useBooking, useBookingAction } from '../hooks';

import { ActionPanel, isPanelAction, type PanelAction } from './action-panel';
import { DetailRow } from './detail-row';
import { BookingStatusBadge } from './status-badge';

/** What the status means for the person looking at it. */
const STATUS_HINTS: Partial<Record<Role, Record<BookingStatus, string>>> = {
  CUSTOMER: {
    PENDING: 'অ্যাডমিন আপনার কাজের জন্য একজন মিস্ত্রী ঠিক করছেন।',
    ASSIGNED: 'মিস্ত্রী ঠিক হয়েছে। তিনি কাজটা নিলে তার ফোন নম্বর এখানে দেখতে পাবেন।',
    ACCEPTED: 'মিস্ত্রী কাজটা নিয়েছেন, ঠিক করা সময়ে আসবেন। দরকার হলে ফোন করুন।',
    IN_PROGRESS: 'মিস্ত্রী কাজ শুরু করেছেন।',
    COMPLETED: 'মিস্ত্রী কাজ শেষ করেছেন। সব ঠিক থাকলে নিশ্চিত করুন, সমস্যা থাকলে অভিযোগ করুন।',
    CONFIRMED: 'কাজ শেষ, আপনি নিশ্চিত করেছেন। মিস্ত্রী ২৪/৭ ব্যবহারের জন্য ধন্যবাদ।',
    DISPUTED: 'আপনার অভিযোগ অ্যাডমিন দেখছেন। তিনি দুই পক্ষের সাথে কথা বলবেন।',
    CANCELLED: 'বুকিংটা বাতিল হয়েছে।',
  },
  WORKER: {
    PENDING: 'এই কাজ এখন আর আপনার নামে নেই।',
    ASSIGNED:
      'অ্যাডমিন এই কাজ আপনাকে দিয়েছেন। নিতে পারলে গ্রহণ করুন, না পারলে কারণ লিখে প্রত্যাখ্যান করুন।',
    ACCEPTED: 'আপনি কাজটা নিয়েছেন। পৌঁছে কাজের আগের ছবি তুলে কাজ শুরু করুন।',
    IN_PROGRESS: 'কাজ চলছে। শেষ হলে পরের ছবি আর মোট বিল দিয়ে কাজ সম্পন্ন করুন।',
    COMPLETED: 'গ্রাহক নিশ্চিত করার অপেক্ষায়।',
    CONFIRMED: 'গ্রাহক কাজ নিশ্চিত করেছেন।',
    DISPUTED: 'গ্রাহক অভিযোগ করেছেন। অ্যাডমিন আপনার সাথে যোগাযোগ করবেন।',
    CANCELLED: 'বুকিংটা বাতিল হয়েছে।',
  },
};

/** The main step of each action goes first and in orange; the way out is a plain button. */
const PRIMARY_ACTIONS: readonly BookingAction[] = ['ACCEPT', 'START', 'COMPLETE', 'CONFIRM'];

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <BookingDetail id={id} />;
}

/** One booking: where it stands, who is coming, the details, photos and history. */
export function BookingDetail({ id }: { id: string }) {
  const booking = useBooking(id);
  const role = useMe().data?.role ?? null;
  const [panel, setPanel] = useState<PanelAction | null>(null);
  const accept = useBookingAction(id, 'ACCEPT');
  const back =
    role === 'WORKER'
      ? { href: '/jobs', label: 'আমার কাজ' }
      : { href: '/bookings', label: 'আমার বুকিং' };

  const backLink = (
    <Link
      href={back.href}
      className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {back.label}
    </Link>
  );

  if (booking.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {backLink}
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">লোড হচ্ছে…</span>
        </div>
      </div>
    );
  }
  if (booking.isError) {
    const error = toApiError(booking.error);
    return (
      <div className="flex flex-col gap-4">
        {backLink}
        <Card>
          {error.status === 404 ? (
            <EmptyState
              icon={CalendarX2}
              title="এই বুকিং পাওয়া যায়নি"
              description="বুকিংটা হয়তো আপনার নয়, বা আর আপনার নামে নেই।"
            />
          ) : (
            <ErrorState
              message={error.message}
              onRetry={() => void booking.refetch()}
              retrying={booking.isRefetching}
            />
          )}
        </Card>
      </div>
    );
  }

  const data = booking.data;
  // Admin-only actions never reach a customer or worker; keep only what this page can do.
  const actions = data.actions
    .filter((action) => action === 'ACCEPT' || isPanelAction(action))
    .sort((a, b) => Number(PRIMARY_ACTIONS.includes(b)) - Number(PRIMARY_ACTIONS.includes(a)));
  const hint = role ? STATUS_HINTS[role]?.[data.status] : undefined;

  return (
    <div className="flex flex-col gap-4">
      {backLink}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{data.skill.nameBn}</h1>
        <BookingStatusBadge status={data.status} />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">বুকিং নম্বর {data.bookingNo}</p>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          {hint || data.finalAmount !== null ? (
            <Card className={cn(data.status === 'COMPLETED' && 'border-primary bg-primary/5')}>
              <CardContent className="flex flex-col gap-2">
                {hint ? <p>{hint}</p> : null}
                {data.finalAmount !== null ? (
                  <p className="flex items-center justify-between">
                    <span className="text-muted-foreground">মোট বিল</span>
                    <span className="text-2xl font-bold text-primary">
                      {formatTaka(data.finalAmount)}
                    </span>
                  </p>
                ) : null}
                {data.cancelledReason ? (
                  <p className="text-muted-foreground">কারণ: {data.cancelledReason}</p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {actions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {actions.map((action) => (
                <Button
                  key={action}
                  size="lg"
                  variant={PRIMARY_ACTIONS.includes(action) ? 'action' : 'outline'}
                  className="h-11 flex-1 sm:flex-none"
                  aria-expanded={isPanelAction(action) ? panel === action : undefined}
                  disabled={accept.isPending}
                  onClick={() => {
                    if (isPanelAction(action)) {
                      setPanel(panel === action ? null : action);
                      return;
                    }
                    // Accept has no form: it goes at once. A failure shows above, fresh data below.
                    setPanel(null);
                    accept.mutate({}, { onError: () => void booking.refetch() });
                  }}
                >
                  {action === 'ACCEPT' && accept.isPending
                    ? 'পাঠানো হচ্ছে…'
                    : BOOKING_ACTION_LABELS[action]}
                </Button>
              ))}
            </div>
          ) : null}
          {accept.isError ? <FormError message={toApiError(accept.error).message} /> : null}
          {panel && actions.includes(panel) ? (
            <ActionPanel key={panel} booking={data} action={panel} onClose={() => setPanel(null)} />
          ) : null}

          <Card>
            <CardContent className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">কাজের তথ্য</h2>
              <dl className="grid gap-3 sm:grid-cols-2">
                <DetailRow label="কখন" value={formatDateTime(data.scheduledAt)} />
                <DetailRow label="এলাকা" value={data.area.nameBn} />
                <DetailRow label="ঠিকানা" value={data.address} className="sm:col-span-2" />
                <DetailRow label="কাজের বিবরণ" value={data.description} className="sm:col-span-2" />
                {data.requestedWorker && role !== 'WORKER' ? (
                  <DetailRow
                    label="যে মিস্ত্রীকে চেয়েছিলেন"
                    value={data.requestedWorker.name ?? data.requestedWorker.workerCode ?? '—'}
                  />
                ) : null}
              </dl>
            </CardContent>
          </Card>
          <Photos booking={data} />
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-20">
          {role === 'WORKER' ? (
            <Person
              title="গ্রাহক"
              name={data.customer.name}
              phone={data.customer.phone}
              hiddenPhone="কাজটা গ্রহণ করলে গ্রাহকের ফোন নম্বর দেখতে পাবেন।"
            />
          ) : data.worker ? (
            <Person
              title="মিস্ত্রী"
              name={data.worker.name}
              code={data.worker.workerCode}
              avatarUrl={data.worker.avatarUrl}
              phone={data.worker.phone}
              hiddenPhone="মিস্ত্রী কাজটা গ্রহণ করলে তার ফোন নম্বর দেখতে পাবেন।"
            />
          ) : (
            <Card>
              <CardContent className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">মিস্ত্রী</h2>
                <p className="text-muted-foreground">এখনো ঠিক হয়নি।</p>
              </CardContent>
            </Card>
          )}
          <Timeline booking={data} />
        </div>
      </div>
    </div>
  );
}

function Person({
  title,
  name,
  code,
  avatarUrl = null,
  phone,
  hiddenPhone,
}: {
  title: string;
  name: string | null;
  code?: string | null;
  avatarUrl?: string | null;
  phone: string | null;
  hiddenPhone: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="flex items-center gap-3">
          <Avatar src={avatarUrl} name={name ?? title} className="size-12 text-lg" />
          <div className="flex flex-col">
            <span className="font-semibold">{name ?? '—'}</span>
            {code ? <span className="text-sm text-muted-foreground">{code}</span> : null}
            {phone ? (
              <span className="text-sm text-muted-foreground">{formatPhoneLocal(phone)}</span>
            ) : null}
          </div>
        </div>
        {phone ? (
          <Button asChild variant="outline" className="h-11">
            <a href={`tel:${phone}`}>
              <Phone aria-hidden />
              ফোন করুন
            </a>
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{hiddenPhone}</p>
        )}
      </CardContent>
    </Card>
  );
}

function Photos({ booking }: { booking: Booking }) {
  if (booking.media.length === 0) return null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {BOOKING_MEDIA_KINDS.map((kind) => {
          const items = booking.media.filter((item) => item.kind === kind);
          if (items.length === 0) return null;
          return (
            <section key={kind} className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">{BOOKING_MEDIA_KIND_LABELS[kind]}</h2>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {items.map((item) => (
                  <li key={item.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived Cloudinary link */}
                    <img
                      src={item.url}
                      alt={BOOKING_MEDIA_KIND_LABELS[kind]}
                      className="aspect-square w-full rounded-lg bg-muted object-cover"
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}

function Timeline({ booking }: { booking: Booking }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">ইতিহাস</h2>
        <ol className="flex flex-col gap-3">
          {booking.timeline.map((entry, i) => (
            <li key={`${entry.toStatus}-${entry.createdAt}-${i}`} className="flex gap-2.5">
              <span
                aria-hidden
                className={cn(
                  'mt-1.5 size-2.5 shrink-0 rounded-full',
                  i === booking.timeline.length - 1 ? 'bg-primary' : 'bg-border',
                )}
              />
              <div className="flex flex-col">
                <span className="font-semibold">{BOOKING_STATUS_LABELS[entry.toStatus]}</span>
                <span className="text-sm text-muted-foreground">
                  {formatDateTime(entry.createdAt)}
                  {entry.changedBy
                    ? ` · ${entry.changedBy.role === 'ADMIN' ? ROLE_LABELS.ADMIN : (entry.changedBy.name ?? ROLE_LABELS[entry.changedBy.role])}`
                    : ''}
                </span>
                {entry.note ? <span className="text-sm">{entry.note}</span> : null}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
