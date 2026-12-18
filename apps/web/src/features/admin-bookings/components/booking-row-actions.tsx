'use client';

import type { BookingSummary } from '@/contracts';
import { Eye, Phone, UserPlus } from 'lucide-react';
import { detailHref } from '@/components/ui/detail-dialog';
import { useState } from 'react';

import {
  RowActionItem,
  RowActionLink,
  RowActionNote,
  RowActions,
  RowActionSeparator,
} from '@/components/data-table/row-actions';
import { useBooking } from '@/features/bookings/hooks';

import { actionText, adminFormActions, needsPayment, type AdminFormAction } from '../actions';

import { BookingActionDialog } from './booking-actions';

/**
 * A booking's row menu. What the admin may do comes with the full booking, so it is read when
 * the menu first opens; assigning a worker needs the candidate list on the booking's page.
 */
export function BookingRowActions({ booking }: { booking: BookingSummary }) {
  const [opened, setOpened] = useState(false);
  const [action, setAction] = useState<AdminFormAction | null>(null);
  const detail = useBooking(booking.id, opened);
  const full = detail.data;
  const actions = full ? adminFormActions(full.actions) : [];
  const open = action !== null && actions.includes(action) ? action : null;
  const href = detailHref('/admin/bookings', booking.id);

  return (
    <>
      <RowActions
        label={`বুকিং ${booking.bookingNo}`}
        onOpenChange={(next) => next && setOpened(true)}
      >
        <RowActionLink icon={Eye} href={href}>
          বিস্তারিত দেখুন
        </RowActionLink>
        {full?.actions.includes('ASSIGN') ? (
          <RowActionLink icon={UserPlus} href={href}>
            মিস্ত্রী দিন
          </RowActionLink>
        ) : null}
        {booking.worker?.phone ? (
          <RowActionLink icon={Phone} href={`tel:${booking.worker.phone}`}>
            মিস্ত্রীকে কল করুন
          </RowActionLink>
        ) : null}
        {detail.isPending ? (
          <RowActionNote>লোড হচ্ছে…</RowActionNote>
        ) : detail.isError ? (
          <RowActionNote>কাজগুলো আনা যায়নি</RowActionNote>
        ) : actions.length ? (
          <>
            <RowActionSeparator />
            {actions.map((name) => (
              <RowActionItem
                key={name}
                destructive={!needsPayment(name)}
                onSelect={() => setAction(name)}
              >
                {actionText(name, booking.status).button}
              </RowActionItem>
            ))}
          </>
        ) : null}
      </RowActions>
      {full ? (
        <BookingActionDialog booking={full} action={open} onClose={() => setAction(null)} />
      ) : null}
    </>
  );
}
