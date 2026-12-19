'use client';

import type { AdminComplaint } from '@/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { DetailPage } from '@/components/layout/detail-page';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Person } from '@/features/bookings/components/booking-parts';
import {
  ComplaintResolution,
  ComplaintStatusBadge,
} from '@/features/complaints/components/complaint-parts';
import { Section } from '@/features/shop/components/order-parts';
import { formatDateTime } from '@/lib/format';

import { useAdminComplaint } from '../hooks';

import { ComplaintActions } from './complaint-actions';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function AdminComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useAdminComplaint(id);
  return (
    <DetailPage
      back={{ href: '/admin/complaints', label: 'সব অভিযোগ' }}
      query={query}
      missing="এই অভিযোগ পাওয়া যায়নি"
    >
      {(complaint) => <Details complaint={complaint} />}
    </DetailPage>
  );
}

/** A worker's own page goes by the worker's id, which a complaint does not have. */
const personHref = ({ id, role }: AdminComplaint['raisedBy']) =>
  role === 'CUSTOMER' ? `/admin/customers/${id}` : undefined;

function Details({ complaint }: { complaint: AdminComplaint }) {
  const { booking, raisedBy, against } = complaint;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">অভিযোগ</h1>
        <ComplaintStatusBadge status={complaint.status} />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        জমা হয়েছে {formatDateTime(complaint.createdAt)}
      </p>
      <DetailColumns
        main={
          <Section title="কী হয়েছে">
            <p className="break-words whitespace-pre-line">{complaint.description}</p>
            {booking ? (
              <Link
                href={`/admin/bookings/${booking.id}`}
                className="w-fit py-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                বুকিং {booking.bookingNo} দেখুন
              </Link>
            ) : (
              <p className="text-sm text-muted-foreground">কোনো বুকিংয়ের সাথে যুক্ত নয়</p>
            )}
            <ComplaintResolution complaint={complaint} resolvedBy={complaint.resolvedBy?.name} />
            <ComplaintActions complaint={complaint} />
          </Section>
        }
        side={
          <>
            <Person
              title="অভিযোগ করেছেন"
              name={raisedBy.name}
              phone={raisedBy.phone}
              href={personHref(raisedBy)}
              hiddenPhone="ফোন নম্বর নেই।"
            />
            {against ? (
              <Person
                title="যাঁর বিরুদ্ধে"
                name={against.name}
                phone={against.phone}
                href={personHref(against)}
                hiddenPhone="ফোন নম্বর নেই।"
              />
            ) : null}
          </>
        }
      />
    </>
  );
}
