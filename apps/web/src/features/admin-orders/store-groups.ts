import type { AdminOrderItem, StoreRef } from '@/contracts';

export interface StoreItems {
  store: StoreRef;
  items: AdminOrderItem[];
}

/** The lines of an order by the store they were sold from: ours first, then in order. */
export function itemsByStore(items: readonly AdminOrderItem[]): StoreItems[] {
  const groups = new Map<number, StoreItems>();
  for (const item of items) {
    const group = groups.get(item.store.id);
    if (group) group.items.push(item);
    else groups.set(item.store.id, { store: item.store, items: [item] });
  }
  return [...groups.values()].sort((a, b) => Number(b.store.isOwn) - Number(a.store.isOwn));
}
