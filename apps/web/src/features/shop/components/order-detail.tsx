'use client';

import {
  canResubmitOrderPayment,
  DELIVERY_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  ORDER_STATUS_LABELS,
  toBanglaDigits,
  type OrderDetail as OrderData,
} from '@mistri/shared';
import { ArrowLeft, PackageX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { OFFICE_ADDRESS } from '@/lib/site-info';
import { cn } from '@/lib/utils';

import { useOrder } from '../hooks';
import { mayNeedRefund, orderHint, paymentText } from '../orders';

import { CancelOrderForm } from './cancel-order-form';
import { OrderStatusBadge } from './order-status-badge';
import { ProductImage } from './product-image';
import { ResubmitPayment } from './resubmit-payment';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/orders"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        আমার অর্ডার
      </Link>
      <OrderDetail id={id} />
    </div>
  );
}

function OrderDetail({ id }: { id: string }) {
  const order = useOrder(id);
  if (order.isPending) {
    return (
      <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
        <span className="sr-only">লোড হচ্ছে…</span>
      </div>
    );
  }
  // Checked by data: a failed refetch must not throw away a half-filled form.
  if (!order.data) {
    const error = toApiError(order.error);
    return (
      <Card>
        {/* 400: the id in the link is not an id at all. */}
        {error.status === 404 || error.status === 400 ? (
          <EmptyState
            icon={PackageX}
            title="এই অর্ডার পাওয়া যায়নি"
            description="লিংকটা ঠিক আছে কি না দেখুন। অর্ডারটা হয়তো অন্য অ্যাকাউন্টের।"
          />
        ) : (
          <ErrorState
            message={error.message}
            onRetry={() => void order.refetch()}
            retrying={order.isRefetching}
          />
        )}
      </Card>
    );
  }
  return <OrderView order={order.data} />;
}

function OrderView({ order }: { order: OrderData }) {
  const [cancelling, setCancelling] = useState(false);
  const hint = orderHint(order);
  const canCancel = order.actions.includes('CANCEL');

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">অর্ডার {order.orderNo}</h1>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {canResubmitOrderPayment(order) ? <ResubmitPayment order={order} /> : null}
          {hint ? (
            <Section>
              <p role="status">{hint}</p>
              {order.cancelledReason ? (
                <p className="text-muted-foreground">কারণ: {order.cancelledReason}</p>
              ) : null}
              {mayNeedRefund(order) ? (
                <p className="text-muted-foreground">
                  পাঠানো টাকা অ্যাডমিন হাতে ফেরত দেন। টাকা না পেলে{' '}
                  <Link href="/contact" className="font-medium underline underline-offset-4">
                    আমাদের সাথে যোগাযোগ করুন
                  </Link>
                  ।
                </p>
              ) : null}
              {order.status === 'READY_FOR_PICKUP' && OFFICE_ADDRESS ? (
                <p className="text-muted-foreground">ঠিকানা: {OFFICE_ADDRESS}</p>
              ) : null}
            </Section>
          ) : null}

          <Section title="জিনিসপত্র">
            <ul className="flex flex-col gap-3">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <ProductImage
                    src={item.imageUrl ?? undefined}
                    alt=""
                    className="size-14 shrink-0 rounded-lg"
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Link
                      href={`/shop/${item.productId}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {item.nameBn}
                    </Link>
                    <span className="text-sm text-muted-foreground">
                      {formatTaka(item.unitPrice)} × {toBanglaDigits(item.quantity)}
                    </span>
                  </span>
                  <span className="font-medium">{formatTaka(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="flex flex-col gap-1 border-t pt-3">
              <Amount label="পণ্যের দাম" amount={formatTaka(order.subtotal)} />
              <Amount
                label="ডেলিভারি চার্জ"
                amount={order.deliveryFee === 0 ? 'নেই' : formatTaka(order.deliveryFee)}
              />
              <div className="flex items-baseline justify-between gap-3 pt-1">
                <dt className="font-semibold">মোট</dt>
                <dd className="text-2xl font-bold text-primary">{formatTaka(order.total)}</dd>
              </div>
            </dl>
          </Section>

          {canCancel && cancelling ? (
            <CancelOrderForm order={order} onClose={() => setCancelling(false)} />
          ) : canCancel ? (
            <Button
              variant="outline"
              className="h-11 w-full px-5 sm:w-fit"
              onClick={() => setCancelling(true)}
            >
              অর্ডার বাতিল করুন
            </Button>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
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
              <DetailRow
                label="যোগাযোগের নম্বর"
                value={toBanglaDigits(formatPhoneLocal(order.phone))}
              />
              <DetailRow label="টাকা" value={paymentText(order)} />
              {order.trxId ? <DetailRow label="TrxID" value={order.trxId} /> : null}
              {order.senderAccount ? (
                <DetailRow
                  label="যে নম্বর থেকে পাঠিয়েছেন"
                  value={toBanglaDigits(formatPhoneLocal(order.senderAccount))}
                />
              ) : null}
              {order.note ? <DetailRow label="নোট" value={order.note} /> : null}
            </dl>
          </Section>
          <Section title="ইতিহাস">
            <History history={order.history} />
          </Section>
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
        {children}
      </CardContent>
    </Card>
  );
}

function History({ history }: { history: OrderData['history'] }) {
  return (
    <ol className="flex flex-col gap-3">
      {history.map((entry, i) => (
        <li key={`${entry.toStatus}-${entry.createdAt}`} className="flex gap-2.5">
          <span
            aria-hidden
            className={cn(
              'mt-1.5 size-2.5 shrink-0 rounded-full',
              i === history.length - 1 ? 'bg-primary' : 'bg-border',
            )}
          />
          <div className="flex flex-col">
            <span className="font-semibold">{ORDER_STATUS_LABELS[entry.toStatus]}</span>
            <span className="text-sm text-muted-foreground">{formatDateTime(entry.createdAt)}</span>
            {entry.note ? <span className="text-sm">{entry.note}</span> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Amount({ label, amount }: { label: string; amount: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{amount}</dd>
    </div>
  );
}
