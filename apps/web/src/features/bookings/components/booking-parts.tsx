import {
  BOOKING_MEDIA_KINDS,
  BOOKING_MEDIA_KIND_LABELS,
  BOOKING_STATUS_LABELS,
  ROLE_LABELS,
  formatPhoneLocal,
  type Booking,
} from '@/contracts';
import { Phone } from 'lucide-react';
import Link from 'next/link';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

export function Person({
  title,
  name,
  code,
  avatarUrl = null,
  phone,
  hiddenPhone,
  href,
}: {
  title: string;
  name: string | null;
  code?: string | null;
  avatarUrl?: string | null;
  phone: string | null;
  hiddenPhone: string;
  /** The staff's page about this person. */
  href?: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="flex items-center gap-3">
          <Avatar src={avatarUrl} name={name ?? title} className="size-12 text-lg" />
          <div className="flex flex-col">
            {href ? (
              <Link href={href} className="font-semibold text-primary hover:underline">
                {name ?? 'নাম নেই'}
              </Link>
            ) : (
              <span className="font-semibold">{name ?? '—'}</span>
            )}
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

export function Photos({ booking }: { booking: Booking }) {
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

export function Timeline({ booking }: { booking: Booking }) {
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
                <span className="font-semibold">
                  {entry.fromStatus === entry.toStatus
                    ? 'তথ্য বদল'
                    : BOOKING_STATUS_LABELS[entry.toStatus]}
                </span>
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
