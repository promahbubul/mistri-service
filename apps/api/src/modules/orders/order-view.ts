import type { Prisma } from '../../db/index.ts';
import {
  availableOrderActions,
  type customerPaymentMethodSchema,
  type Order,
  type OrderActor,
  type OrderStatusLog,
} from '../../contracts/index.ts';
import type { z } from 'zod';

import type { Storage } from '../../lib/storage.ts';
import { toArea } from '../catalog/catalog.service.ts';

/** What every order view reads: items with the product's first image, and the area. */
export const orderInclude = {
  area: true,
  items: {
    orderBy: { id: 'asc' },
    include: {
      product: { select: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
    },
  },
} as const satisfies Prisma.OrderInclude;

type CustomerPaymentMethod = z.infer<typeof customerPaymentMethodSchema>;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** The order as `actor` sees it; `actions` are the buttons that actor may press now. */
export function toOrder(row: OrderRow, actor: OrderActor, storage: Storage): Order {
  return {
    id: row.id,
    orderNo: row.orderNo,
    status: row.status,
    deliveryMethod: row.deliveryMethod,
    address: row.address,
    area: row.area ? toArea(row.area) : null,
    phone: row.phone,
    note: row.note,
    items: row.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      nameBn: item.nameBn,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
      imageUrl: storage.tryPublicUrl(item.product.images[0]?.mediaKey ?? null),
    })),
    subtotal: row.subtotal,
    deliveryFee: row.deliveryFee,
    total: row.total,
    // Orders are created only with customer methods (createOrderBodySchema).
    paymentMethod: row.paymentMethod as CustomerPaymentMethod,
    paymentStatus: row.paymentStatus,
    trxId: row.trxId,
    senderAccount: row.senderAccount,
    cancelledReason: row.cancelledReason,
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    actions: availableOrderActions(row, actor),
  };
}

export function toOrderStatusLog(row: {
  fromStatus: OrderStatusLog['fromStatus'];
  toStatus: OrderStatusLog['toStatus'];
  note: string | null;
  createdAt: Date;
}): OrderStatusLog {
  return {
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
  };
}
