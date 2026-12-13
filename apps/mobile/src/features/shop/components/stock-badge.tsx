import type { Product } from '@/contracts';

import { Badge } from '@/components/ui/badge';

import { stockLevel, stockText } from '../format';

const TONES = { OUT: 'danger', LOW: 'action', IN: 'success' } as const;

export function StockBadge({ product }: { product: Pick<Product, 'stock' | 'unit'> }) {
  return <Badge label={stockText(product)} tone={TONES[stockLevel(product.stock)]} />;
}
