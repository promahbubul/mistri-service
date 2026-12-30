import {
  formatTaka,
  ORDER_STATUS_LABELS,
  toBanglaDigits,
  type Order,
  type OrderItem,
  type OrderStatusLog,
} from '@/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { ProductImage } from './product-image';

/** Some of the lines under a heading, e.g. the store they come from (staff only). */
export interface OrderItemGroup {
  key: string;
  title: ReactNode;
  items: OrderItem[];
}

function ItemList({ items }: { items: OrderItem[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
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
  );
}

/** What was bought and what it costs; `groups` splits the lines under headings. */
export function OrderItems({ order, groups }: { order: Order; groups?: OrderItemGroup[] }) {
  return (
    <Section title="জিনিসপত্র">
      {groups ? (
        groups.map((group) => (
          <section key={group.key} className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3 border-b pb-1">
              <h3 className="font-semibold">{group.title}</h3>
              <span className="text-sm text-muted-foreground">
                {formatTaka(group.items.reduce((sum, item) => sum + item.lineTotal, 0))}
              </span>
            </div>
            <ItemList items={group.items} />
          </section>
        ))
      ) : (
        <ItemList items={order.items} />
      )}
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
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
        {children}
      </CardContent>
    </Card>
  );
}

type HistoryEntry = OrderStatusLog & { changedBy?: { name: string | null } | null };

/** Oldest first. Only the admin's orders say who made each change. */
export function OrderHistory({ history }: { history: HistoryEntry[] }) {
  return (
    <Section title="ইতিহাস">
      <ol className="flex flex-col gap-3">
        {history.map((entry, i) => (
          <li key={`${entry.toStatus}-${entry.createdAt}-${i}`} className="flex gap-2.5">
            <span
              aria-hidden
              className={cn(
                'mt-1.5 size-2.5 shrink-0 rounded-full',
                i === history.length - 1 ? 'bg-primary' : 'bg-border',
              )}
            />
            <div className="flex flex-col">
              <span className="font-semibold">
                {entry.fromStatus === entry.toStatus
                  ? 'তথ্য বদল'
                  : ORDER_STATUS_LABELS[entry.toStatus]}
              </span>
              <span className="text-sm text-muted-foreground">
                {formatDateTime(entry.createdAt)}
                {entry.changedBy?.name ? ` · ${entry.changedBy.name}` : ''}
              </span>
              {entry.note ? <span className="text-sm">{entry.note}</span> : null}
            </div>
          </li>
        ))}
      </ol>
    </Section>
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
