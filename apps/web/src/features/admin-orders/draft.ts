import {
  editableOrderFields,
  formatPhoneLocal,
  type AdminOrderDetail,
  type AdminUpdateOrderBody,
} from '@/contracts';

/** What the fields of the order's edit form hold. */
export interface OrderDraft {
  phone: string;
  address: string;
  areaId: string;
  note: string;
  /** Product id → quantity; 0 takes the product off the order. */
  items: Record<string, number>;
}

export function draftOfOrder(order: AdminOrderDetail): OrderDraft {
  return {
    phone: formatPhoneLocal(order.phone),
    address: order.address ?? '',
    areaId: order.area ? String(order.area.id) : '',
    note: order.note ?? '',
    items: Object.fromEntries(order.items.map((item) => [item.productId, item.quantity])),
  };
}

/** Only what was changed and may change; an empty body means nothing was. */
export function toAdminUpdateOrderBody(
  draft: OrderDraft,
  order: AdminOrderDetail,
): AdminUpdateOrderBody {
  const may = editableOrderFields(order);
  const old = draftOfOrder(order);
  const itemsChanged = order.items.some(
    ({ productId }) => draft.items[productId] !== old.items[productId],
  );
  return {
    ...(draft.phone.trim() !== old.phone ? { phone: draft.phone } : {}),
    ...(draft.note.trim() !== old.note ? { note: draft.note } : {}),
    ...(may.address && draft.address.trim() !== old.address ? { address: draft.address } : {}),
    ...(may.address && draft.areaId !== old.areaId ? { areaId: Number(draft.areaId) } : {}),
    ...(may.items && itemsChanged
      ? {
          items: order.items
            .map(({ productId }) => ({ productId, quantity: draft.items[productId] ?? 0 }))
            .filter(({ quantity }) => quantity !== 0),
        }
      : {}),
  };
}
