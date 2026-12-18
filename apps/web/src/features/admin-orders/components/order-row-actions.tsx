'use client';

import { canReviewOrderPayment, type AdminOrder, type OrderAction } from '@/contracts';
import { BadgeCheck, Eye, Phone } from 'lucide-react';
import { detailHref } from '@/components/ui/detail-dialog';
import { useState } from 'react';

import {
  RowActionItem,
  RowActionLink,
  RowActionNote,
  RowActions,
  RowActionSeparator,
} from '@/components/data-table/row-actions';

import { actionText } from '../actions';
import { useAdminOrder } from '../hooks';

import { OrderActionDialog } from './order-actions';

/** An order's row menu. Its allowed moves come with the full order, read when the menu opens. */
export function OrderRowActions({ order }: { order: AdminOrder }) {
  const [opened, setOpened] = useState(false);
  const [chosen, setChosen] = useState<OrderAction | null>(null);
  const detail = useAdminOrder(order.id, opened);
  const full = detail.data;
  const action = full && chosen && full.actions.includes(chosen) ? chosen : null;
  const href = detailHref('/admin/orders', order.id);

  return (
    <>
      <RowActions label={`অর্ডার ${order.orderNo}`} onOpenChange={(next) => next && setOpened(true)}>
        <RowActionLink icon={Eye} href={href}>
          বিস্তারিত দেখুন
        </RowActionLink>
        {canReviewOrderPayment(order) ? (
          <RowActionLink icon={BadgeCheck} href={href}>
            টাকা যাচাই করুন
          </RowActionLink>
        ) : null}
        <RowActionLink icon={Phone} href={`tel:${order.phone}`}>
          ক্রেতাকে কল করুন
        </RowActionLink>
        {detail.isPending ? (
          <RowActionNote>লোড হচ্ছে…</RowActionNote>
        ) : detail.isError ? (
          <RowActionNote>কাজগুলো আনা যায়নি</RowActionNote>
        ) : full?.actions.length ? (
          <>
            <RowActionSeparator />
            {full.actions.map((name) => (
              <RowActionItem
                key={name}
                destructive={name === 'CANCEL'}
                onSelect={() => setChosen(name)}
              >
                {actionText(name, full).button}
              </RowActionItem>
            ))}
          </>
        ) : null}
      </RowActions>
      {full ? (
        <OrderActionDialog order={full} action={action} onClose={() => setChosen(null)} />
      ) : null}
    </>
  );
}
