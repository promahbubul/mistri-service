'use client';

import {
  DELIVERY_METHOD_LABELS,
  editableOrderFields,
  formatPhoneLocal,
  isMobileWallet,
  type AdminOrderDetail as OrderData,
} from '@/contracts';
import { ArrowLeft, PackageX, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Button } from '@/components/ui/button';
import { StoreName } from '@/features/admin-stores/components/store-parts';
import { Person } from '@/features/bookings/components/booking-parts';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { OrderHistory, OrderItems, Section } from '@/features/shop/components/order-parts';
import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { paymentText } from '@/features/shop/orders';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

import { adminOrderHint } from '../actions';
import { useAdminOrder } from '../hooks';
import { itemsByStore } from '../store-groups';

import { OrderActions } from './order-actions';
import { OrderEditForm } from './order-edit-form';
import { PaymentCard } from './payment-review';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminOrderDetail key={id} id={id} />;
}

export function AdminOrderDetail({ id }: { id: string }) {
  const query = useAdminOrder(id);
  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/admin/orders"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব অর্ডার
      </Link>
      {query.data ? (
        <Details order={query.data} />
      ) : query.isError ? (
        // A malformed id in the address is a 400 from the api.
        [400, 404].includes(toApiError(query.error).status) ? (
          <EmptyState icon={PackageX} title="এই অর্ডার পাওয়া যায়নি" />
        ) : (
          <ErrorState
            message={toApiError(query.error).message}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        )
      ) : (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">অর্ডারের তথ্য আনা হচ্ছে…</span>
        </div>
      )}
    </div>
  );
}

function Details({ order }: { order: OrderData }) {
  const [editing, setEditing] = useState(false);
  const editable = editableOrderFields(order).contact;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">অর্ডার {order.orderNo}</h1>
        <OrderStatusBadge status={order.status} />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        অর্ডার দেওয়া হয়েছে {formatDateTime(order.createdAt)}
      </p>

      <DetailColumns
        main={
          <>
            <Section>
              <p role="status">{adminOrderHint(order)}</p>
              {order.cancelledReason ? (
                <p className="text-muted-foreground">কারণ: {order.cancelledReason}</p>
              ) : null}
              <OrderActions order={order} />
              {editable && !editing ? (
                <Button
                  variant="outline"
                  className="h-11 w-fit px-4"
                  onClick={() => setEditing(true)}
                >
                  <Pencil className="size-4" aria-hidden />
                  তথ্য বদলান
                </Button>
              ) : null}
            </Section>
            {editable && editing ? (
              // A confirmed order has fewer fields to edit.
              <Section title="অর্ডারের তথ্য বদলান">
                <OrderEditForm key={order.status} order={order} onDone={() => setEditing(false)} />
              </Section>
            ) : null}
            {isMobileWallet(order.paymentMethod) ? <PaymentCard order={order} /> : null}
            <OrderItems
              order={order}
              groups={itemsByStore(order.items).map(({ store, items }) => ({
                key: String(store.id),
                title: <StoreName store={store} />,
                items,
              }))}
            />
          </>
        }
        side={
          <>
            <Person
              title="ক্রেতা"
              href={`/admin/customers/${order.buyer.id}`}
              name={order.buyer.name}
              // The number given for this order; the account may have another one.
              phone={order.phone}
              hiddenPhone="ফোন নম্বর নেই।"
            />
            <Section title="ডেলিভারি আর টাকা">
              <dl className="flex flex-col gap-3">
                <DetailRow
                  label="কীভাবে নেবেন"
                  value={DELIVERY_METHOD_LABELS[order.deliveryMethod]}
                />
                {order.address ? (
                  <DetailRow
                    label="ঠিকানা"
                    value={[order.address, order.area?.nameBn].filter(Boolean).join(', ')}
                  />
                ) : null}
                {order.buyer.phone !== order.phone ? (
                  <DetailRow label="অ্যাকাউন্টের নম্বর" value={formatPhoneLocal(order.buyer.phone)} />
                ) : null}
                <DetailRow label="টাকা" value={paymentText(order)} />
                {order.note ? <DetailRow label="ক্রেতার নোট" value={order.note} /> : null}
              </dl>
            </Section>
            <OrderHistory history={order.history} />
          </>
        }
      />
    </>
  );
}
