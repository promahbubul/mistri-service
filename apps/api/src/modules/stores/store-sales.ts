import type { PrismaClient } from '../../db/index.ts';
import {
  dhakaDayRangeToUtc,
  type ProductSalesRow,
  type SalesFigures,
  type StoreRef,
  type StoreSales,
  type StoreSalesQuery,
  type StoreSalesRow,
} from '../../contracts/index.ts';

const emptyFigures = (): SalesFigures => ({
  quantity: 0,
  revenue: 0,
  cost: 0,
  profit: 0,
  unpricedQuantity: 0,
});

/** Adds one group of order lines (same product, store and cost price) to `into`. */
function addGroup(
  into: SalesFigures,
  group: { unitCost: number | null; quantity: number; revenue: number },
) {
  into.quantity += group.quantity;
  into.revenue += group.revenue;
  if (group.unitCost === null) {
    into.unpricedQuantity += group.quantity;
    return;
  }
  const cost = group.unitCost * group.quantity;
  into.cost += cost;
  into.profit += group.revenue - cost;
}

/**
 * Sales and profit of DELIVERED orders delivered in the Dhaka days `from`..`to`, per store and
 * per product, from each order line's saved store and cost price. The delivery fee is left out.
 * The database sums the lines, grouped by product, store and cost price.
 */
export async function loadStoreSales(
  prisma: PrismaClient,
  query: StoreSalesQuery,
): Promise<StoreSales> {
  const { start, end } = dhakaDayRangeToUtc(query.from, query.to);
  const groups = await prisma.orderItem.groupBy({
    by: ['productId', 'storeId', 'unitCost'],
    where: {
      order: { status: 'DELIVERED', deliveredAt: { gte: start, lt: end } },
      ...(query.storeId !== undefined ? { storeId: query.storeId } : {}),
    },
    _sum: { quantity: true, lineTotal: true },
  });

  const storeIds = [...new Set(groups.map((group) => group.storeId))];
  const productIds = [...new Set(groups.map((group) => group.productId))];
  const [stores, products] = await Promise.all([
    prisma.store.findMany({
      where: { id: { in: storeIds } },
      select: { id: true, nameBn: true, isOwn: true },
    }),
    prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, nameBn: true },
    }),
  ]);
  const storeById = new Map<number, StoreRef>(stores.map((store) => [store.id, store]));
  const nameById = new Map(products.map((product) => [product.id, product.nameBn]));

  const totals = emptyFigures();
  const byStore = new Map<number, StoreSalesRow>();
  const byProduct = new Map<string, ProductSalesRow>();
  for (const group of groups) {
    // Both are foreign keys (ON DELETE RESTRICT), so they always exist.
    const store = storeById.get(group.storeId);
    if (!store) continue;
    const line = {
      unitCost: group.unitCost,
      quantity: group._sum.quantity ?? 0,
      revenue: group._sum.lineTotal ?? 0,
    };
    addGroup(totals, line);

    let storeRow = byStore.get(store.id);
    if (!storeRow) {
      storeRow = { store, ...emptyFigures(), payable: 0 };
      byStore.set(store.id, storeRow);
    }
    addGroup(storeRow, line);

    const productKey = `${group.productId}:${store.id}`;
    let productRow = byProduct.get(productKey);
    if (!productRow) {
      productRow = {
        productId: group.productId,
        nameBn: nameById.get(group.productId) ?? '',
        store,
        ...emptyFigures(),
      };
      byProduct.set(productKey, productRow);
    }
    addGroup(productRow, line);
  }

  const storeRows = [...byStore.values()].map((row) => ({
    ...row,
    payable: row.store.isOwn ? 0 : row.cost,
  }));
  storeRows.sort(
    (a, b) =>
      Number(b.store.isOwn) - Number(a.store.isOwn) ||
      b.revenue - a.revenue ||
      a.store.nameBn.localeCompare(b.store.nameBn),
  );
  const productRows = [...byProduct.values()].sort(
    (a, b) => b.revenue - a.revenue || a.nameBn.localeCompare(b.nameBn),
  );

  return {
    totals: { ...totals, payable: storeRows.reduce((sum, row) => sum + row.payable, 0) },
    stores: storeRows,
    products: productRows,
  };
}
