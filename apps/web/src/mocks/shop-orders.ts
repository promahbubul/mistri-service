/** Fake orders for the mock API: POST /orders with the rules written in @mistri/shared shop.ts. */
import {
  buildOrderNo,
  calculateOrderTotals,
  createOrderBodySchema,
  dataResponse,
  isUploadKeyOwnedBy,
  orderSchema,
  SHOP_ERROR_MESSAGES,
  availableOrderActions,
  type AuthUser,
  type Order,
} from '@mistri/shared';

import { badUploadKey, fail, ok, validationError, type MockResult } from './bookings';
import { MOCK_AREAS } from './catalog-data';
import type { MoneyStore } from './commissions';
import { MOCK_PRODUCTS, MOCK_SHOP_SETTINGS } from './shop';

export interface StoredOrder extends Omit<Order, 'actions'> {
  buyerId: string;
  proofKey: string | null;
}

export function createOrder(
  body: unknown,
  buyer: AuthUser,
  orders: StoredOrder[],
  money: MoneyStore,
): MockResult {
  if (buyer.role === 'ADMIN') return fail(403, 'FORBIDDEN', 'অ্যাডমিন অর্ডার দিতে পারেন না');
  const parsed = createOrderBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const data = parsed.data;

  const lines = data.items.flatMap(({ productId, quantity }) => {
    const product = MOCK_PRODUCTS.find((p) => p.id === productId);
    return product ? [{ product, quantity }] : [];
  });
  if (lines.length < data.items.length) {
    return fail(409, 'PRODUCT_UNAVAILABLE', SHOP_ERROR_MESSAGES.PRODUCT_UNAVAILABLE);
  }
  const { lineTotals, ...totals } = calculateOrderTotals(
    lines.map(({ product, quantity }) => ({ unitPrice: product.price, quantity })),
    data.deliveryMethod,
    MOCK_SHOP_SETTINGS.homeDeliveryFee,
  );
  if (totals.total !== data.expectedTotal) {
    return fail(409, 'ORDER_PRICE_CHANGED', SHOP_ERROR_MESSAGES.ORDER_PRICE_CHANGED);
  }
  if (
    data.trxId !== null &&
    [...orders, ...money.settlements].some(
      (paid) =>
        paid.trxId === data.trxId &&
        ('method' in paid ? paid.method : paid.paymentMethod) === data.paymentMethod,
    )
  ) {
    return fail(409, 'TRX_ID_ALREADY_USED', 'এই TrxID আগেই ব্যবহার হয়েছে');
  }
  if (data.proofKey && !isUploadKeyOwnedBy(data.proofKey, 'PAYMENT_PROOF', buyer.id)) {
    return badUploadKey(['proofKey'], data.proofKey);
  }

  const now = new Date();
  const order: StoredOrder = {
    id: crypto.randomUUID(),
    buyerId: buyer.id,
    orderNo: buildOrderNo(orders.length + 1, now),
    status: 'PLACED',
    deliveryMethod: data.deliveryMethod,
    address: data.address,
    area: MOCK_AREAS.find((area) => area.id === data.areaId) ?? null,
    phone: data.phone,
    note: data.note,
    items: lines.map(({ product, quantity }, i) => ({
      id: crypto.randomUUID(),
      productId: product.id,
      nameBn: product.nameBn,
      unitPrice: product.price,
      quantity,
      lineTotal: lineTotals[i] ?? 0,
      imageUrl: product.images[0]?.url ?? null,
    })),
    ...totals,
    paymentMethod: data.paymentMethod,
    paymentStatus: 'PENDING',
    trxId: data.trxId,
    senderAccount: data.senderAccount,
    proofKey: data.proofKey,
    cancelledReason: null,
    confirmedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  orders.unshift(order);
  return ok(
    dataResponse(orderSchema),
    { data: { ...order, actions: availableOrderActions(order, 'BUYER') } },
    201,
  );
}
