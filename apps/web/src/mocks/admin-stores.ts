/**
 * Fake /admin/stores for the MSW handlers: the store list, its changes and the sales report. Rules
 * come from src/contracts, like the api. The fake orders do not keep a store or a cost price per
 * line, so the report takes them from the product as it is now.
 */
import {
  adminListStoresQuerySchema,
  createStoreBodySchema,
  dataResponse,
  dhakaDayRangeToUtc,
  errorResponseSchema,
  STORE_ERROR_MESSAGES,
  storeSalesQuerySchema,
  storeSalesSchema,
  storeSchema,
  updateStoreBodySchema,
  type AdminProduct,
  type ProductSalesRow,
  type SalesFigures,
  type Store,
  type StoreSalesRow,
} from '@/contracts';
import { z } from 'zod';

import { fail, ok, validationError, type MockResult } from './bookings';
import type { StoredOrder } from './shop-orders';
import { MOCK_OTHER_STORE, MOCK_OWN_STORE } from './shop';

const ADDED_AT = '2026-12-01T04:00:00.000Z';

const seedStores = (): Store[] => [
  {
    ...MOCK_OWN_STORE,
    ownerName: null,
    phone: null,
    address: null,
    note: null,
    isActive: true,
    productCount: 0,
    createdAt: ADDED_AT,
    updatedAt: ADDED_AT,
  },
  {
    ...MOCK_OTHER_STORE,
    ownerName: 'রহিম মিয়া',
    phone: '+8801300000900',
    address: 'ফুলবাড়িয়া বাজার',
    note: null,
    isActive: true,
    productCount: 0,
    createdAt: ADDED_AT,
    updatedAt: ADDED_AT,
  },
];

let stores = seedStores();
export const resetMockStores = () => {
  stores = seedStores();
};

/** The active stores, for checking a product's storeId. */
export const activeMockStore = (id: number) =>
  stores.find((store) => store.id === id && store.isActive) ?? null;

const withCount = (store: Store, products: readonly AdminProduct[]): Store => ({
  ...store,
  productCount: products.filter((product) => product.store.id === store.id).length,
});

const nameTaken = (nameBn: string, id?: number) =>
  stores.some((store) => store.nameBn === nameBn && store.id !== id);

const takenResult = () =>
  ok(
    errorResponseSchema,
    {
      error: {
        code: 'STORE_NAME_TAKEN',
        message: STORE_ERROR_MESSAGES.STORE_NAME_TAKEN,
        details: [{ path: 'body.nameBn', message: STORE_ERROR_MESSAGES.STORE_NAME_TAKEN }],
      },
    },
    409,
  );

/** GET, POST /admin/stores and PATCH, DELETE /admin/stores/:id. The caller checks for staff. */
export function adminStoreRoute(
  method: string,
  id: string,
  body: unknown,
  query: Record<string, unknown>,
  products: AdminProduct[],
  orders: readonly StoredOrder[],
): MockResult {
  if (method === 'GET') {
    const parsed = adminListStoresQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { isActive } = parsed.data;
    const rows = stores
      .filter((store) => isActive === undefined || store.isActive === isActive)
      .sort((a, b) => Number(b.isOwn) - Number(a.isOwn) || a.nameBn.localeCompare(b.nameBn, 'bn'))
      .map((store) => withCount(store, products));
    return ok(dataResponse(z.array(storeSchema)), { data: rows });
  }
  if (method === 'POST') {
    const parsed = createStoreBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error.issues);
    if (nameTaken(parsed.data.nameBn)) return takenResult();
    const now = new Date().toISOString();
    const store: Store = {
      id: Math.max(0, ...stores.map((s) => s.id)) + 1,
      isOwn: false,
      ...parsed.data,
      productCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    stores.push(store);
    return ok(dataResponse(storeSchema), { data: store }, 201);
  }

  const index = stores.findIndex((store) => store.id === Number(id));
  const saved = stores[index];
  if (!saved) return fail(404, 'STORE_NOT_FOUND', STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
  if (method === 'DELETE') {
    if (saved.isOwn) return fail(409, 'OWN_STORE_LOCKED', STORE_ERROR_MESSAGES.OWN_STORE_LOCKED);
    const sold = orders.some((order) =>
      order.items.some(
        (item) => products.find((p) => p.id === item.productId)?.store.id === saved.id,
      ),
    );
    if (withCount(saved, products).productCount > 0 || sold) {
      return fail(409, 'STORE_IN_USE', STORE_ERROR_MESSAGES.STORE_IN_USE);
    }
    stores.splice(index, 1);
    return { status: 204, body: null };
  }
  const parsed = updateStoreBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  if (saved.isOwn && parsed.data.isActive === false) {
    return fail(409, 'OWN_STORE_LOCKED', STORE_ERROR_MESSAGES.OWN_STORE_LOCKED);
  }
  if (parsed.data.nameBn !== undefined && nameTaken(parsed.data.nameBn, saved.id)) {
    return takenResult();
  }
  const store: Store = { ...saved, ...parsed.data, updatedAt: new Date().toISOString() };
  stores[index] = store;
  // Products show the store by name.
  for (const [i, product] of products.entries()) {
    if (product.store.id === store.id) {
      products[i] = {
        ...product,
        store: { id: store.id, nameBn: store.nameBn, isOwn: store.isOwn },
      };
    }
  }
  return ok(dataResponse(storeSchema), { data: withCount(store, products) });
}

const emptyFigures = (): SalesFigures => ({
  quantity: 0,
  revenue: 0,
  cost: 0,
  profit: 0,
  unpricedQuantity: 0,
});

function add(into: SalesFigures, quantity: number, revenue: number, unitCost: number | null) {
  into.quantity += quantity;
  into.revenue += revenue;
  if (unitCost === null) {
    into.unpricedQuantity += quantity;
    return;
  }
  into.cost += unitCost * quantity;
  into.profit += revenue - unitCost * quantity;
}

/** GET /admin/stores/sales. The caller checks for an admin. */
export function storeSalesRoute(
  query: Record<string, unknown>,
  products: readonly AdminProduct[],
  orders: readonly StoredOrder[],
): MockResult {
  const parsed = storeSalesQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { start, end } = dhakaDayRangeToUtc(parsed.data.from, parsed.data.to);
  const totals = emptyFigures();
  const byStore = new Map<number, StoreSalesRow>();
  const byProduct = new Map<string, ProductSalesRow>();
  for (const order of orders) {
    if (order.status !== 'DELIVERED' || !order.deliveredAt) continue;
    const at = new Date(order.deliveredAt);
    if (at < start || at >= end) continue;
    for (const item of order.items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) continue;
      const { store } = product;
      if (parsed.data.storeId !== undefined && store.id !== parsed.data.storeId) continue;
      const unitCost = product.costPrice ?? null;
      add(totals, item.quantity, item.lineTotal, unitCost);
      const storeRow = byStore.get(store.id) ?? { store, ...emptyFigures(), payable: 0 };
      byStore.set(store.id, storeRow);
      add(storeRow, item.quantity, item.lineTotal, unitCost);
      const key = `${product.id}:${store.id}`;
      const productRow = byProduct.get(key) ?? {
        productId: product.id,
        nameBn: product.nameBn,
        store,
        ...emptyFigures(),
      };
      byProduct.set(key, productRow);
      add(productRow, item.quantity, item.lineTotal, unitCost);
    }
  }
  const storeRows = [...byStore.values()]
    .map((row) => ({ ...row, payable: row.store.isOwn ? 0 : row.cost }))
    .sort((a, b) => Number(b.store.isOwn) - Number(a.store.isOwn) || b.revenue - a.revenue);
  return ok(dataResponse(storeSalesSchema), {
    data: {
      totals: { ...totals, payable: storeRows.reduce((sum, row) => sum + row.payable, 0) },
      stores: storeRows,
      products: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue),
    },
  });
}
