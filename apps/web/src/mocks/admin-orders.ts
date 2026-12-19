/**
 * Fake admin order routes for the MSW handlers: GET /admin/orders, GET /admin/orders/:id, POST
 * /admin/orders/:id/<action> and /payment. They change the same orders the buyer sees, and the
 * stock of the same products. Rules come from src/contracts, like the api.
 */
import {
  adminListOrdersQuerySchema,
  adminOrderDetailSchema,
  adminOrderSchema,
  adminUpdateOrderBodySchema,
  availableOrderActions,
  calculateOrderTotals,
  cancelOrderBodySchema,
  canReviewOrderPayment,
  dataResponse,
  editableOrderFields,
  nextOrderStatus,
  ORDER_ACTION_ROUTES,
  ORDER_ACTIONS,
  ORDER_STOCK_TAKEN_STATUSES,
  orderNoteBodySchema,
  orderPaymentReady,
  paginatedResponse,
  paymentStatusAfterAction,
  reviewOrderPaymentBodySchema,
  SHOP_ERROR_MESSAGES,
  type AdminProduct,
  type OrderAction,
} from '@/contracts';

import { MOCK_AREAS } from './catalog-data';
import { fail, ok, page, uploadUrl, validationError, type MockResult } from './bookings';
import type { StoredOrder } from './shop-orders';

interface Admin {
  id: string;
  name: string | null;
}

const shown = (order: StoredOrder) => ({
  ...order,
  proofUrl: order.proofKey ? uploadUrl(order.proofKey) : null,
  actions: availableOrderActions(order, 'ADMIN'),
});

const detail = (order: StoredOrder) =>
  ok(dataResponse(adminOrderDetailSchema), { data: shown(order) });

const refuse = (code: keyof typeof SHOP_ERROR_MESSAGES) =>
  fail(409, code, SHOP_ERROR_MESSAGES[code]);

function list(query: Record<string, unknown>, orders: readonly StoredOrder[]): MockResult {
  const parsed = adminListOrdersQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { status, paymentStatus, deliveryMethod, buyerId, from, to } = parsed.data;
  const q = parsed.data.q?.toUpperCase();
  const rows = orders.filter(
    (o) =>
      (!status || o.status === status) &&
      (!paymentStatus || o.paymentStatus === paymentStatus) &&
      (!deliveryMethod || o.deliveryMethod === deliveryMethod) &&
      (!buyerId || o.buyer.id === buyerId) &&
      (!q || o.orderNo === q || o.trxId?.startsWith(q)) &&
      (!from || o.createdAt >= from) &&
      (!to || o.createdAt < to),
  );
  return ok(paginatedResponse(adminOrderSchema), page(rows.map(shown), parsed.data));
}

/** Adds `sign` × the ordered quantities to the stock. New objects: the seed products are shared. */
function moveStock(order: StoredOrder, sign: 1 | -1, products: AdminProduct[]) {
  for (const { productId, quantity } of order.items) {
    const index = products.findIndex((p) => p.id === productId);
    const product = products[index];
    if (product) products[index] = { ...product, stock: product.stock + sign * quantity };
  }
}

function act(
  order: StoredOrder,
  action: OrderAction,
  body: unknown,
  admin: Admin,
  products: AdminProduct[],
): MockResult {
  const parsed =
    action === 'CANCEL'
      ? cancelOrderBodySchema.transform(({ reason }) => ({ note: reason })).safeParse(body)
      : orderNoteBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const to = nextOrderStatus(order, action, 'ADMIN');
  if (!to) return refuse('ORDER_STATUS_CONFLICT');
  if (action === 'CONFIRM') {
    if (!orderPaymentReady(order)) return refuse('ORDER_PAYMENT_NOT_VERIFIED');
    const short = order.items.some(
      (item) => (products.find((p) => p.id === item.productId)?.stock ?? 0) < item.quantity,
    );
    if (short) return refuse('OUT_OF_STOCK');
    moveStock(order, -1, products);
  }
  if (action === 'CANCEL' && ORDER_STOCK_TAKEN_STATUSES.includes(order.status)) {
    moveStock(order, 1, products);
  }
  const now = new Date().toISOString();
  const note = parsed.data.note || null;
  Object.assign(order, {
    status: to,
    paymentStatus: paymentStatusAfterAction(action, order) ?? order.paymentStatus,
    ...(action === 'CONFIRM' ? { confirmedAt: now } : {}),
    ...(action === 'DELIVER' ? { deliveredAt: now } : {}),
    ...(action === 'CANCEL' ? { cancelledAt: now, cancelledReason: note } : {}),
    updatedAt: now,
    history: [
      ...order.history,
      { fromStatus: order.status, toStatus: to, note, createdAt: now, changedBy: admin },
    ],
  });
  return detail(order);
}

/** PATCH: the rules of editableOrderFields; the total is counted again. */
function update(order: StoredOrder, body: unknown, admin: Admin): MockResult {
  const parsed = adminUpdateOrderBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { phone, note, address, areaId, items } = parsed.data;
  const may = editableOrderFields(order);
  if (
    !may.contact ||
    (!may.address && (address !== undefined || areaId !== undefined)) ||
    (!may.items && items !== undefined)
  ) {
    return refuse('ORDER_STATUS_CONFLICT');
  }
  const kept = order.items.flatMap((item) => {
    const quantity = items
      ? items.find((wanted) => wanted.productId === item.productId)?.quantity
      : item.quantity;
    return quantity ? [{ ...item, quantity, lineTotal: item.unitPrice * quantity }] : [];
  });
  const { subtotal, total } = calculateOrderTotals(kept, order.deliveryMethod, order.deliveryFee);
  const now = new Date().toISOString();
  Object.assign(order, {
    phone: phone ?? order.phone,
    note: note === undefined ? order.note : note,
    address: address ?? order.address,
    area: MOCK_AREAS.find((area) => area.id === areaId) ?? order.area,
    items: kept,
    subtotal,
    total,
    updatedAt: now,
    history: [
      ...order.history,
      {
        fromStatus: order.status,
        toStatus: order.status,
        note: 'অফিস থেকে বদলানো হয়েছে',
        createdAt: now,
        changedBy: admin,
      },
    ],
  });
  return detail(order);
}

function reviewPayment(order: StoredOrder, body: unknown, admin: Admin): MockResult {
  const parsed = reviewOrderPaymentBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  if (!canReviewOrderPayment(order)) return refuse('ORDER_PAYMENT_ALREADY_REVIEWED');
  const now = new Date().toISOString();
  Object.assign(
    order,
    parsed.data.decision === 'VERIFIED'
      ? { paymentStatus: 'PAID', paymentVerifiedBy: admin, paymentVerifiedAt: now }
      : { paymentStatus: 'FAILED' },
    { updatedAt: now },
  );
  return detail(order);
}

/** `path` is what follows /admin/orders: "", "<id>" or "<id>/<action>". */
export function adminOrderRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  admin: Admin,
  orders: readonly StoredOrder[],
  products: AdminProduct[],
): MockResult | null {
  if (!path) return method === 'GET' ? list(query, orders) : null;
  const [id, route] = path.split('/');
  const order = orders.find((o) => o.id === id);
  if (!order) return fail(404, 'ORDER_NOT_FOUND', SHOP_ERROR_MESSAGES.ORDER_NOT_FOUND);
  if (method === 'GET') return detail(order);
  if (method === 'PATCH') return update(order, body, admin);
  if (route === 'payment') return reviewPayment(order, body, admin);
  const action = ORDER_ACTIONS.find((name) => ORDER_ACTION_ROUTES[name] === route);
  return action ? act(order, action, body, admin, products) : null;
}
