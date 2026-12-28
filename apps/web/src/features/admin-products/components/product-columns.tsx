import { PRODUCT_UNIT_LABELS, toBanglaDigits, type AdminProduct } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';

import { Badge } from '@/components/ui/badge';
import { ProductImage } from '@/features/shop/components/product-image';
import { StockBadge } from '@/features/shop/components/stock-badge';
import { priceText, stockLevel } from '@/features/shop/format';
import { cn } from '@/lib/utils';

import { ProductActiveSwitch, ProductButtons } from './product-cells';

const column = createColumnHelper<AdminProduct>();

export function ProductStock({ product }: { product: AdminProduct }) {
  return stockLevel(product.stock) === 'IN' ? (
    <Badge variant="secondary">
      স্টক {toBanglaDigits(product.stock)} {PRODUCT_UNIT_LABELS[product.unit]}
    </Badge>
  ) : (
    <StockBadge product={product} />
  );
}

/** The admin's product table: picture and name, price, sections, stock, on/off, edit. */
export const productColumns = [
  column.accessor('nameBn', {
    header: 'পণ্য',
    cell: ({ row }) => (
      <span className="flex items-center gap-3 font-medium">
        <ProductImage
          src={row.original.images[0]?.url}
          alt=""
          className={cn('size-12 shrink-0 rounded-lg', !row.original.isActive && 'opacity-50')}
        />
        {row.original.nameBn}
      </span>
    ),
  }),
  column.accessor('price', {
    header: 'দাম',
    meta: { align: 'end' },
    cell: ({ row }) => (
      <span className="font-medium whitespace-nowrap text-primary">{priceText(row.original)}</span>
    ),
  }),
  column.accessor((product) => product.store.nameBn, {
    id: 'store',
    header: 'দোকান',
    cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span>,
  }),
  column.accessor((product) => product.skills.map((skill) => skill.nameBn).join(', '), {
    id: 'skills',
    header: 'বিভাগ',
    enableSorting: false,
    meta: { wide: true },
    cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span>,
  }),
  column.accessor('stock', {
    header: 'স্টক',
    cell: ({ row }) => <ProductStock product={row.original} />,
  }),
  column.accessor('isActive', {
    header: 'শপে',
    cell: ({ row }) => <ProductActiveSwitch product={row.original} />,
  }),
  column.display({
    id: 'edit',
    header: () => <span className="sr-only">বদলান</span>,
    meta: { align: 'end' },
    cell: ({ row }) => <ProductButtons product={row.original} />,
  }),
];
