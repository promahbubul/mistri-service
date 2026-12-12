/**
 * The cart's rules, without React. The cart keeps only what was chosen: names, prices and stock
 * always come fresh from the API, so an old cart never shows an old price.
 */
import {
  calculateOrderTotals,
  ORDER_MAX_LINES,
  ORDER_MAX_QUANTITY,
  type DeliveryMethod,
  type Product,
} from '@mistri/shared';
import { z } from 'zod';

const cartItemSchema = z.object({
  productId: z.string(),
  /** Only to name a product that is no longer on sale. */
  nameBn: z.string(),
  quantity: z.number().int().min(1).max(ORDER_MAX_QUANTITY),
});
export type CartItem = z.infer<typeof cartItemSchema>;

/** What the browser had stored, or an empty cart when it is not a cart (any more). */
export function readCart(saved: unknown): CartItem[] {
  const parsed = z.object({ items: z.array(cartItemSchema) }).safeParse(saved);
  return parsed.success ? parsed.data.items.slice(0, ORDER_MAX_LINES) : [];
}

const clamp = (quantity: number) => Math.min(Math.max(quantity, 1), ORDER_MAX_QUANTITY);

/** Adds to the line that is already there. `null` = the cart has no room for another product. */
export function addItem(
  items: CartItem[],
  product: Pick<Product, 'id' | 'nameBn'>,
  quantity: number,
): CartItem[] | null {
  const old = items.find((item) => item.productId === product.id);
  if (old) return setQuantity(items, product.id, old.quantity + quantity);
  if (items.length >= ORDER_MAX_LINES) return null;
  return [...items, { productId: product.id, nameBn: product.nameBn, quantity: clamp(quantity) }];
}

export const setQuantity = (items: CartItem[], productId: string, quantity: number): CartItem[] =>
  items.map((item) =>
    item.productId === productId ? { ...item, quantity: clamp(quantity) } : item,
  );

export interface CartLine {
  item: CartItem;
  /** `null` = no longer on sale. */
  product: Product | null;
}

type SellableLine = CartLine & { product: Product };
const sellable = (line: CartLine): line is SellableLine => line.product !== null;

export const hasUnavailable = (lines: CartLine[]) => !lines.every(sellable);

/** Too little stock is only a warning: the admin takes the stock when confirming (0006 §9). */
export const isShort = ({ item, product }: CartLine) =>
  product !== null && product.stock < item.quantity;

/** The money, counted exactly like the api does (it refuses another total). */
export const cartTotals = (
  lines: CartLine[],
  deliveryMethod: DeliveryMethod,
  homeDeliveryFee: number,
) =>
  calculateOrderTotals(
    lines
      .filter(sellable)
      .map(({ item, product }) => ({ unitPrice: product.price, quantity: item.quantity })),
    deliveryMethod,
    homeDeliveryFee,
  );

/** Changes whenever something the buyer pays for changes: a product, a quantity, a price, the fee. */
export const quoteKey = (lines: CartLine[], homeDeliveryFee: number) =>
  JSON.stringify([
    homeDeliveryFee,
    ...lines.map(({ item, product }) => [item.productId, item.quantity, product?.price ?? null]),
  ]);
