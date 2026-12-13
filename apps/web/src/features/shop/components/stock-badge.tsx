import type { Product } from '@/contracts';

import { Badge } from '@/components/ui/badge';

import { stockLevel, stockText } from '../format';

const VARIANTS = { OUT: 'destructive', LOW: 'outline', IN: 'secondary' } as const;

export function StockBadge({ product }: { product: Pick<Product, 'stock' | 'unit'> }) {
  return <Badge variant={VARIANTS[stockLevel(product.stock)]}>{stockText(product)}</Badge>;
}
