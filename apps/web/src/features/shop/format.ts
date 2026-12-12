import {
  formatTaka,
  LOW_STOCK_THRESHOLD,
  PRODUCT_UNIT_LABELS,
  toBanglaDigits,
  type Product,
} from '@mistri/shared';

/** "৳৩৫/মিটার" */
export const priceText = ({ price, unit }: Pick<Product, 'price' | 'unit'>) =>
  `${formatTaka(price)}/${PRODUCT_UNIT_LABELS[unit]}`;

export type StockLevel = 'OUT' | 'LOW' | 'IN';

export function stockLevel(stock: number): StockLevel {
  if (stock === 0) return 'OUT';
  return stock <= LOW_STOCK_THRESHOLD ? 'LOW' : 'IN';
}

/** The number only when it is low: "মাত্র ৩ মিটার আছে". */
export function stockText({ stock, unit }: Pick<Product, 'stock' | 'unit'>): string {
  const level = stockLevel(stock);
  if (level === 'OUT') return 'স্টক শেষ';
  if (level === 'IN') return 'স্টকে আছে';
  return `মাত্র ${toBanglaDigits(stock)} ${PRODUCT_UNIT_LABELS[unit]} আছে`;
}
